import { z } from 'zod'
import {
  MAX_COMPARED,
  MAX_LISTED_FILES,
  MIN_COMPARED,
  NO_TESTS,
  OUTCOMES,
  type Comparison
} from '../../shared/comparison'
import { AGENT_KINDS, WORK_STEP_STATUSES } from '../../shared/types'

const agent = z.enum(AGENT_KINDS)

const count = z.number().int().nonnegative()

const changes = z.object({
  commit: z.string(),
  files: z
    .array(z.object({ path: z.string(), added: count.nullable(), removed: count.nullable() }))
    .max(MAX_LISTED_FILES),
  total: z.object({ files: count, added: count, removed: count }),
  uncommitted: count
})

const tests = z.discriminatedUnion('result', [
  z.object({
    commit: z.string(),
    result: z.enum(['passed', 'failed']),
    passed: count.optional(),
    failed: count.optional()
  }),
  z.object({ commit: z.string(), result: z.literal('none'), why: z.enum(NO_TESTS) })
])

const review = z.object({
  steps: z.array(z.object({ skill: z.string(), status: z.enum(WORK_STEP_STATUSES) })),
  stuck: z.boolean(),
  fixed: count,
  left: count
})

const member = z.object({
  agent,
  accountId: z.string(),
  taskId: z.string().nullable(),
  sessionId: z.string().nullable(),
  branch: z.string().nullable(),
  sent: z.literal(true).optional(),
  notStarted: z.string().optional(),
  ended: z
    .object({
      outcome: z.enum(OUTCOMES),
      message: z.string(),
      error: z.string().optional(),
      account: z.string(),
      workMs: z.number().nonnegative()
    })
    .optional(),
  changes: changes.optional(),
  tests: tests.optional(),
  review: review.optional()
})

const decision = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('pick'),
    agent,
    step: z.enum(['merging', 'discarding', 'done']),
    commit: z.string().optional(),
    undone: z.boolean().optional()
  }),
  z.object({
    kind: z.literal('keep'),
    agent,
    step: z.enum(['discarding', 'asking', 'done'])
  }),
  z.object({ kind: z.literal('reject'), step: z.enum(['discarding', 'done']) })
])

const comparison: z.ZodType<Comparison> = z
  .object({
    id: z.string(),
    projectId: z.string(),
    title: z.string(),
    text: z.string(),
    baseCommit: z.string(),
    remote: z.literal(true).optional(),
    createdAt: z.string(),
    skillFlowId: z.string().nullable(),
    members: z.array(member).min(MIN_COMPARED).max(MAX_COMPARED),
    leftAccounts: z.array(z.string()).optional(),
    decision: decision.nullable()
  })
  .refine(({ members }) => new Set(members.map(({ agent }) => agent)).size === members.length)
  .refine(
    ({ members, decision }) =>
      !decision ||
      decision.kind === 'reject' ||
      members.some(({ agent }) => agent === decision.agent)
  )

export function validComparisons(value: unknown): boolean {
  return z.array(comparison).safeParse(value).success
}
