import type {
  AppState,
  LocalMergePolicy,
  MergePolicy,
  SessionSkillFlow,
  TicketRef
} from '../../shared/types'
import { linearIssueUrlId } from '../../shared/linear'
import { JIRA_KEY } from '../../shared/jira'
import { jiraSite } from '../jira/api'
import { tEnglish } from '../../renderer/src/strings/t'
import { byId } from '../../shared/by-id'
import { held } from '../../shared/comparison'
import { projectLocalMerge } from '../../shared/local-merge'
import type { CheckerBrief } from '../work/fresh-checks'
import { checkerRules, skillFlowRules } from '../work/rules'
import { lessonRules } from '../../shared/orchestrator/summaries'
import { orchestratorRules, plannerRules } from '../orchestrator/flow'

export function effectiveMergePolicy(state: AppState, taskId: string): MergePolicy {
  const task = byId(state.tasks, taskId, 'task')
  if (held(state, taskId)) return 'manual'
  const project = byId(state.projects, task.projectId, 'project')
  return project.overrides.mergePolicy ?? state.settings.mergePolicy
}

export function effectiveLocalMerge(state: AppState, taskId: string): LocalMergePolicy {
  return projectLocalMerge(state, byId(state.tasks, taskId, 'task').projectId)
}

export function defaultBranchOf(baseRef: string): string {
  return baseRef.replace(/^refs\/heads\//, '').replace(/^(?:refs\/remotes\/)?origin\//, '')
}

export function claudeDenyRules(policy: MergePolicy, branch: string): string[] {
  if (policy === 'direct') return []
  const rules = [
    ...[' ', ':', 'refs/heads/'].flatMap((prefix) => [
      `Bash(git push *${prefix}${branch})`,
      `Bash(git push *${prefix}${branch} *)`
    ]),
    'Bash(git push --no-verify*)',
    'Bash(git push -n --no-verify*)',
    'Bash(git push *--no-verify*)',
    'Bash(git -c core.hooksPath=*)'
  ]
  if (policy !== 'pr-auto')
    rules.push(
      'Bash(gh pr merge*)',
      'Bash(gh -R* pr merge*)',
      'Bash(gh --repo* pr merge*)',
      'Bash(gh pr -R* merge*)',
      'Bash(gh pr --repo* merge*)'
    )
  return rules
}

// The rule rebuilds the link from parts it checked, so no other text of the URL reaches the agent.
export function linkedTicketRule(ticket: TicketRef | null | undefined): string | null {
  if (ticket?.provider === 'jira') {
    const url = URL.parse(ticket.url)
    const site = url && jiraSite(url.origin)
    if (!site || !JIRA_KEY.test(ticket.id) || url.pathname !== `/browse/${ticket.id}`) return null
    return tEnglish('tickets.linkedJiraRule', { id: ticket.id, url: `${site}/browse/${ticket.id}` })
  }
  if (ticket?.provider !== 'linear') return null
  const linked = linearIssueUrlId(ticket.url)
  if (linked?.id !== ticket.id) return null
  return tEnglish('tickets.linkedRule', {
    id: ticket.id,
    url: `https://linear.app/${linked.workspace}/issue/${ticket.id}`
  })
}

export function taskPreamble(i: {
  policy: MergePolicy
  hasRemote: boolean
  // Without a remote: whether Moly Lab brings the work into the local folder, or the human does.
  bringsIntoLocalFolder: boolean
  // One of several agents on the same task: the human picks whose work is merged.
  compared?: boolean
  defaultBranch: string
  branch: string
  ticket?: TicketRef | null
  skillFlow?: SessionSkillFlow
  // The session's own flow is off and skillFlow is the one its open items still run under.
  checksOnly?: boolean
  orchestrator?: boolean
  planner?: boolean
  // The English name of the language the author reads, for agent-written summaries and replies.
  language?: string
  checker?: CheckerBrief
  // The project's kept lessons, for a planner or a builder.
  lessons?: string[]
}): string {
  const lessons = lessonRules(i.lessons ?? [])
  if (i.planner)
    return wrapRules([
      ...plannerRules(i.skillFlow !== undefined, i.language ?? 'English'),
      ...lessons
    ])
  if (i.orchestrator) return wrapRules(orchestratorRules(i.language ?? 'English'))
  if (i.checker) return wrapRules(checkerRules(i.checker))
  const localGuard = i.bringsIntoLocalFolder ? 'localFolder' : 'noRemote'
  const guard = i.compared ? 'compared' : i.hasRemote ? i.policy : localGuard
  const lines = [
    tEnglish('mergeGuards.worktree', { branch: i.branch }),
    tEnglish(`mergeGuards.${guard}`, { branch: i.defaultBranch }),
    ...(i.compared ? [tEnglish('mergeGuards.comparedReport')] : []),
    linkedTicketRule(i.ticket),
    ...(i.skillFlow ? skillFlowRules(i.skillFlow, !i.checksOnly) : []),
    ...lessons
  ].filter((line) => line !== null)
  return wrapRules(lines)
}

function wrapRules(lines: string[]): string {
  return `<moly-task-rules>\n${lines.join('\n')}\n</moly-task-rules>`
}

export function withoutTaskRules(text: string): string {
  return text.replace(/^<moly-task-rules>\n[\s\S]*?\n<\/moly-task-rules>\n\n/, '')
}
