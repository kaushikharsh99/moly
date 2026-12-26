import { validSidebarWidth } from '../shared/sidebar-width'
import { DAY_PATTERN } from '../shared/orchestrator/archive'
import { GOAL_MOVES } from '../shared/orchestrator/goal-move'
import { HAND_OVER_WAYS } from '../shared/orchestrator/hand-over'
import {
  CHAT_TEXT_MIN,
  CHAT_TEXT_MAX,
  CHAT_TEXT_STEP,
  validChatTextSize
} from '../shared/chat-text-size'
import { validShortcuts } from '../shared/shortcuts'
import { platform } from './platform'
import {
  CLEANUP_AGES,
  FREE_KINDS,
  STORAGE_KEYS,
  type AutoCleanup,
  type FreeRequest
} from '../shared/storage'
import { isAbsolute } from 'node:path'
import { skillFlowSchema, skillPresetSchema } from './skills/library-index'
import type { SpaceLookValue } from '../shared/space-look'
import { validSpaceColor, SPACE_ICONS } from '../shared/space-look'
import { SIDEBAR_KINDS } from '../shared/sidebar-order'
import { validSelection } from '../shared/selection'
import { isBrowserUrl } from '../shared/web-url'
import { isHiggsfieldMedia, type HiggsfieldMedia } from '../shared/higgsfield'
import { MAX_NOTE_CHARS, MAX_PINS, PICKER_MODES, type BatchInput } from '../shared/frontend-mode'
import { MAX_EDIT_TEXT, STYLE_PROPERTIES, type StyleEdit } from '../shared/direct-edit'
import { TOKEN_CATEGORIES, type ThemeToken } from '../shared/theme'
import { DEVICE_IDS } from '../shared/preview-device'
import { isPositiveInteger } from '../shared/numbers'
import { RESTORE_POINTS } from '../shared/checkpoint'
import { STAR_SCENES } from '../shared/star-scenes'
import { SCHEDULE_TIME, validDays } from '../shared/schedule-time'
import { validLevels, type Level, type Run, type WhoBuilds } from '../shared/orchestrator/builders'
import type { PlanEdit } from '../shared/orchestrator/plan'
import { MAX_GOAL_CHARS } from '../shared/orchestrator/goal-text'
import { CLOCK_TIME } from '../shared/orchestrator/questions'
import {
  ASK_BEFORE,
  AUTOPILOT_LEVELS,
  RECHECK_AFTER_FIXES,
  RUN_ALL_TESTS,
  TESTS_PER_TASK,
  type AskBefore,
  type OrchestratorSettingsChange,
  type QuietHours
} from '../shared/orchestrator/state'
import {
  UPDATABLE_AGENTS,
  AGENT_KINDS,
  SKILL_AGENT_ACCESS,
  SKILL_UPDATE_MODES,
  SKILL_PACK_KINDS,
  COMPACT_MODES,
  CONFIG_VENDORS,
  MIN_PREVIEW_WIDTH,
  PREVIEW_HISTORY_ACTIONS,
  PROMPT_IMAGE_TYPES,
  type PromptImage,
  type PreviewRect,
  MERGE_POLICIES,
  LOCAL_MERGE_POLICIES,
  IDENTITY_FIELDS,
  SPACE_IDENTITY_FIELDS,
  EMPTY_IDENTITY,
  APPEARANCES,
  PREVIEW_SCHEMES,
  KEEP_AWAKE_MODES,
  LID_CLOSED_CHOICES,
  NOTIFICATION_KINDS,
  PERMISSION_POLICIES,
  TICKET_PROVIDERS,
  type ProjectOverridesInput,
  type SkillPreset,
  type StoredSkillFlow,
  type AdoptTaskInput,
  type DeletionTarget,
  type AccountKind,
  type AccountLoginOptions,
  type ConfigModeInput,
  SKILL_SOURCE_PICKS,
  type SkillImportInput,
  type GoalAction,
  type MolyApi,
  type MolyMethod,
  type NewProjectInput,
  type NewTaskInput,
  type ScheduleInput,
  type TicketTaskInput,
  type Ticket,
  type RememberedSelection,
  type Settings,
  type SettingsPatch,
  type GeneralSetting,
  type SpaceIdentity,
  type McpScope,
  type McpServerInput,
  type ConfigScope,
  type PluginOverlay,
  type PackRef,
  type TargetScope
} from '../shared/types'
import {
  MAX_COMPARED,
  MIN_COMPARED,
  type ComparedAgent,
  type ComparisonInput
} from '../shared/comparison'
import { ACCOUNT_LIMITS, validDefaultAgents } from '../shared/comparison-limit'
import { JIRA_KEY } from '../shared/jira'
import type { OrchestratorLimits } from '../shared/orchestrator/state'
import { FAST_MODE_CHOICES, WORK_SOURCES } from '../shared/orchestrator/state'
import { t } from '../renderer/src/strings/t'
import { decodeImage } from './agents/prompt-images'
import { MAX_IMAGES, messageImagesFit } from '../shared/prompt-images'
import { isRecord } from '../shared/record'
import {
  MAX_REQUESTED_SECRETS,
  MAX_SECRET_NAME_CHARS,
  MAX_SECRET_VALUE_CHARS
} from '../shared/project-secret-limits'
import { validateStrictLink } from './strict/strict-home'
import { APP_LANGUAGE_SETTINGS } from '../shared/app-language'
import { SUMMARY_LANGUAGES } from '../shared/summary-language'

type Check<T> = (value: unknown, name: string) => T
type Params<A extends unknown[]> = { [K in keyof A]-?: readonly [name: string, check: Check<A[K]>] }

class InvalidField extends Error {
  constructor(readonly field: string) {
    super(field)
  }
}

function invalid(field: string): never {
  throw new InvalidField(field)
}

function isOneOf<T extends string>(choices: readonly T[], value: unknown): value is T {
  return choices.some((choice) => choice === value)
}

function oneOf<T extends string>(choices: readonly T[]): Check<T> {
  return (value, name) => (isOneOf(choices, value) ? value : invalid(name))
}

function optional<T>(check: Check<T>): Check<T | undefined> {
  return (value, name) => (value === undefined ? undefined : check(value, name))
}

function exactRecord(
  value: unknown,
  name: string,
  keys: readonly string[]
): Record<string, unknown> {
  if (!isRecord(value)) return invalid(name)
  const extra = Object.keys(value).find((key) => !keys.includes(key))
  return extra === undefined ? value : invalid(`${name}.${extra}`)
}

const promptImages: Check<PromptImage[]> = (value, name) => {
  if (!Array.isArray(value) || value.length > MAX_IMAGES) return invalid(name)
  const sizes: number[] = []
  const images = value.map((item, index) => {
    const path = `${name}.${index}`
    const fields = exactRecord(item, path, ['mimeType', 'data'])
    const image = {
      mimeType: oneOf(PROMPT_IMAGE_TYPES)(fields.mimeType, `${path}.mimeType`),
      data: text(fields.data, `${path}.data`)
    }
    const bytes = decodeImage(image)
    if (!bytes) return invalid(`${path}.data`)
    sizes.push(bytes.length)
    return image
  })
  if (messageImagesFit(sizes).reason !== null) return invalid(name)
  return images
}

const absolutePath: Check<string> = (value, name) =>
  typeof value === 'string' && isAbsolute(value) && !value.includes('\0') ? value : invalid(name)
const nonEmptyText: Check<string> = (value, name) =>
  typeof value === 'string' && value !== '' ? value : invalid(name)
const id = nonEmptyText
const archiveDay: Check<string> = (value, name) =>
  typeof value === 'string' && DAY_PATTERN.test(value) ? value : invalid(name)
const nonBlankText: Check<string> = (value, name) =>
  typeof value === 'string' && value.trim() !== '' ? value : invalid(name)
const text: Check<string> = (value, name) => (typeof value === 'string' ? value : invalid(name))
const credentialText: Check<string> = (value, name) => {
  const text = nonEmptyText(value, name)
  return text.length <= 1024 ? text : invalid(name)
}
const nullable =
  <T>(check: Check<T>): Check<T | null> =>
  (value, name) =>
    value === null ? null : check(value, name)
const nullableId = nullable(id)
const isoTime: Check<string> = (value, name) =>
  typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? value : invalid(name)
const flag: Check<boolean> = (value, name) => (typeof value === 'boolean' ? value : invalid(name))
const nonEmptyTexts: Check<string[]> = (value, name) =>
  Array.isArray(value) &&
  value.every((item): item is string => typeof item === 'string' && item !== '')
    ? value
    : invalid(name)
const ids = nonEmptyTexts
const higgsfieldMedia: Check<HiggsfieldMedia> = (value, name) => {
  const fields = exactRecord(value, name, ['kind', 'url'])
  return isHiggsfieldMedia(fields) ? fields : invalid(name)
}
const agent = oneOf(AGENT_KINDS)
const updatableAgent = oneOf(UPDATABLE_AGENTS)
const configVendor = oneOf(CONFIG_VENDORS)
const accountKind = oneOf<AccountKind>([...AGENT_KINDS, 'github'])
const policy = oneOf(PERMISSION_POLICIES)
const handOverWay = oneOf(HAND_OVER_WAYS)
const goalMove = oneOf(GOAL_MOVES)
const restorePoint = oneOf(RESTORE_POINTS)
const batchInput: Check<BatchInput> = (value, name) => {
  const pins = exactRecord(value, name, ['pins']).pins
  if (!Array.isArray(pins) || pins.length > MAX_PINS) return invalid(`${name}.pins`)
  const read = pins.map((item, index) => {
    const path = `${name}.pins.${index}`
    const fields = exactRecord(item, path, ['pinId', 'note', 'images'])
    const note = text(fields.note, `${path}.note`)
    return {
      pinId: id(fields.pinId, `${path}.pinId`),
      note: note.length <= MAX_NOTE_CHARS ? note : invalid(`${path}.note`),
      images: promptImages(fields.images, `${path}.images`)
    }
  })
  return new Set(read.map(({ pinId }) => pinId)).size === read.length
    ? { pins: read }
    : invalid(`${name}.pins`)
}

const boundedText =
  (max: number): Check<string> =>
  (value, name) => {
    const read = nonEmptyText(value, name)
    return read.length <= max ? read : invalid(name)
  }
const themeToken: Check<ThemeToken> = (value, name) => {
  const fields = exactRecord(value, name, ['category', 'name', 'value'])
  return {
    category: oneOf(TOKEN_CATEGORIES)(fields.category, `${name}.category`),
    name: boundedText(200)(fields.name, `${name}.name`),
    value: boundedText(1_000)(fields.value, `${name}.value`)
  }
}
const styleEdit: Check<StyleEdit> = (value, name) => {
  if (isRecord(value) && value.property === 'text') {
    const fields = exactRecord(value, name, ['property', 'text'])
    const edited = text(fields.text, `${name}.text`)
    return edited.length <= MAX_EDIT_TEXT
      ? { property: 'text', text: edited }
      : invalid(`${name}.text`)
  }
  const fields = exactRecord(value, name, ['property', 'token'])
  return {
    property: oneOf(STYLE_PROPERTIES)(fields.property, `${name}.property`),
    token: themeToken(fields.token, `${name}.token`)
  }
}

const finiteNumber: Check<number> = (value, name) =>
  typeof value === 'number' && Number.isFinite(value) ? value : invalid(name)

const optionName: Check<string | null> = nullable(nonEmptyText)

const run: Check<Run> = (value, name) => {
  const fields = exactRecord(value, name, ['agent', 'model', 'effort'])
  return {
    agent: agent(fields.agent, `${name}.agent`),
    model: optionName(fields.model, `${name}.model`),
    effort: optionName(fields.effort, `${name}.effort`)
  }
}

const level: Check<Level> = (value, name) => {
  const fields = exactRecord(value, name, ['agent', 'model', 'effort', 'upTo'])
  const { upTo, ...rest } = fields
  return { ...run(rest, name), upTo: finiteNumber(upTo, `${name}.upTo`) }
}

const whoBuilds: Check<WhoBuilds> = (value, name) => {
  const fields = exactRecord(value, name, ['levels', 'planner'])
  if (!Array.isArray(fields.levels)) return invalid(`${name}.levels`)
  const levels = fields.levels.map((one, i) => level(one, `${name}.levels.${i}`))
  if (!validLevels(levels)) return invalid(`${name}.levels`)
  return { levels, planner: run(fields.planner, `${name}.planner`) }
}

const planEdit: Check<PlanEdit> = (value, name) => {
  if (isRecord(value) && 'builder' in value) {
    const fields = exactRecord(value, name, ['goalId', 'taskId', 'builder'])
    return {
      goalId: id(fields.goalId, `${name}.goalId`),
      taskId: id(fields.taskId, `${name}.taskId`),
      builder: run(fields.builder, `${name}.builder`)
    }
  }
  const fields = exactRecord(value, name, ['goalId', 'taskId', 'dropped'])
  return {
    goalId: id(fields.goalId, `${name}.goalId`),
    taskId: id(fields.taskId, `${name}.taskId`),
    dropped: flag(fields.dropped, `${name}.dropped`)
  }
}

const askBefore: Check<AskBefore[]> = (value, name) => {
  if (!Array.isArray(value)) return invalid(name)
  const reasons = value.map((reason, index) => oneOf(ASK_BEFORE)(reason, `${name}.${index}`))
  return new Set(reasons).size === reasons.length ? reasons : invalid(name)
}

const clockTime: Check<string> = (value, name) =>
  typeof value === 'string' && CLOCK_TIME.test(value) ? value : invalid(name)

const quietSpan: Check<QuietHours> = (value, name) => {
  const fields = exactRecord(value, name, ['from', 'to'])
  return { from: clockTime(fields.from, `${name}.from`), to: clockTime(fields.to, `${name}.to`) }
}

const orchestratorSettingsChange: Check<OrchestratorSettingsChange> = (value, name) => {
  const fields = exactRecord(value, name, [
    'autopilot',
    'mergeOnItsOwn',
    'sendEachTask',
    'tasksAtOnce',
    'decideQuestionsAfterMinutes',
    'quietHours',
    'alwaysAskBefore',
    'planChecks',
    'taskChecks',
    'recheckAfterFixes',
    'whoBuilds',
    'whoReviews',
    'runAllTests',
    'testsPerTask',
    'taskTestCommand',
    'fullRunCommand',
    'setupCommand',
    'showCost',
    'watchStalls',
    'selfUpdate'
  ])
  const whoReviews = optional(run)(fields.whoReviews, `${name}.whoReviews`)
  const rule = optional(whoBuilds)(fields.whoBuilds, `${name}.whoBuilds`)
  const autopilot = optional(oneOf(AUTOPILOT_LEVELS))(fields.autopilot, `${name}.autopilot`)
  const mergeOnItsOwn = optional(flag)(fields.mergeOnItsOwn, `${name}.mergeOnItsOwn`)
  const sendEachTask = optional(flag)(fields.sendEachTask, `${name}.sendEachTask`)
  const tasksAtOnce = optional((value, name) =>
    value === 'auto' ? 'auto' : nullable(positiveInteger)(value, name)
  )(fields.tasksAtOnce, `${name}.tasksAtOnce`)
  const decideQuestionsAfterMinutes = optional(nullable(positiveInteger))(
    fields.decideQuestionsAfterMinutes,
    `${name}.decideQuestionsAfterMinutes`
  )
  const quietHours = optional(nullable(quietSpan))(fields.quietHours, `${name}.quietHours`)
  const alwaysAskBefore = optional(askBefore)(fields.alwaysAskBefore, `${name}.alwaysAskBefore`)
  const planChecks = optional(nullable(nonEmptyText))(fields.planChecks, `${name}.planChecks`)
  const taskChecks = optional(nullable(nonEmptyText))(fields.taskChecks, `${name}.taskChecks`)
  const recheckAfterFixes = optional(oneOf(RECHECK_AFTER_FIXES))(
    fields.recheckAfterFixes,
    `${name}.recheckAfterFixes`
  )
  const runAllTests = optional(oneOf(RUN_ALL_TESTS))(fields.runAllTests, `${name}.runAllTests`)
  const testsPerTask = optional(oneOf(TESTS_PER_TASK))(fields.testsPerTask, `${name}.testsPerTask`)
  const taskTestCommand = optional(nullable(nonBlankText))(
    fields.taskTestCommand,
    `${name}.taskTestCommand`
  )
  const fullRunCommand = optional(nullable(nonBlankText))(
    fields.fullRunCommand,
    `${name}.fullRunCommand`
  )
  const setupCommand = optional(nullable(nonBlankText))(fields.setupCommand, `${name}.setupCommand`)
  const showCost = optional(flag)(fields.showCost, `${name}.showCost`)
  const watchStalls = optional(flag)(fields.watchStalls, `${name}.watchStalls`)
  const selfUpdate = optional(flag)(fields.selfUpdate, `${name}.selfUpdate`)
  // Only the fields sent: the change is spread over the settings, so an undefined one would erase it.
  return {
    ...(autopilot === undefined ? {} : { autopilot }),
    ...(mergeOnItsOwn === undefined ? {} : { mergeOnItsOwn }),
    ...(sendEachTask === undefined ? {} : { sendEachTask }),
    ...(tasksAtOnce === undefined ? {} : { tasksAtOnce }),
    ...(decideQuestionsAfterMinutes === undefined ? {} : { decideQuestionsAfterMinutes }),
    ...(quietHours === undefined ? {} : { quietHours }),
    ...(alwaysAskBefore === undefined ? {} : { alwaysAskBefore }),
    ...(planChecks === undefined ? {} : { planChecks }),
    ...(taskChecks === undefined ? {} : { taskChecks }),
    ...(recheckAfterFixes === undefined ? {} : { recheckAfterFixes }),
    ...(rule === undefined ? {} : { whoBuilds: rule }),
    ...(whoReviews === undefined ? {} : { whoReviews }),
    ...(runAllTests === undefined ? {} : { runAllTests }),
    ...(testsPerTask === undefined ? {} : { testsPerTask }),
    ...(taskTestCommand === undefined ? {} : { taskTestCommand }),
    ...(fullRunCommand === undefined ? {} : { fullRunCommand }),
    ...(setupCommand === undefined ? {} : { setupCommand }),
    ...(showCost === undefined ? {} : { showCost }),
    ...(watchStalls === undefined ? {} : { watchStalls }),
    ...(selfUpdate === undefined ? {} : { selfUpdate })
  }
}

const isIndex = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 0
const nonNegativeNumber: Check<number> = (value, name) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : invalid(name)

const positiveInteger: Check<number> = (value, name) =>
  isPositiveInteger(value) ? value : invalid(name)

const freeRequests: Check<FreeRequest[]> = (value, name) =>
  Array.isArray(value)
    ? value.map((item, index) => {
        const path = `${name}.${index}`
        const fields = exactRecord(item, path, ['kind', 'ids'])
        return {
          kind: oneOf(FREE_KINDS)(fields.kind, `${path}.kind`),
          ids: ids(fields.ids, `${path}.ids`)
        }
      })
    : invalid(name)

const autoCleanup: Check<AutoCleanup> = (value, name) => {
  const fields = exactRecord(value, name, ['on', 'ageDays', 'kinds'])
  const ageDays = CLEANUP_AGES.find((age) => age === fields.ageDays)
  const kinds = fields.kinds
  if (ageDays === undefined) return invalid(`${name}.ageDays`)
  if (!Array.isArray(kinds)) return invalid(`${name}.kinds`)
  return {
    on: flag(fields.on, `${name}.on`),
    ageDays,
    kinds: kinds.map((kind, index) => oneOf(FREE_KINDS)(kind, `${name}.kinds.${index}`))
  }
}

const SETTINGS: { [K in GeneralSetting]: Check<Exclude<SettingsPatch[K], undefined>> } = {
  offerClipboardScreenshots: flag,
  startWindowForNewAccounts: flag,
  skillAgentAccess: oneOf(SKILL_AGENT_ACCESS),
  previewWidth: nullable((value, name) => {
    const width = nonNegativeNumber(value, name)
    return width >= MIN_PREVIEW_WIDTH ? width : invalid(name)
  }),
  sidebarWidth: (value, name) => (validSidebarWidth(value) ? value : invalid(name)),
  switching: (value, name) => {
    const fields = exactRecord(value, name, [
      'thresholdPct',
      'autoSwitchSameVendor',
      'autoContinueAtReset'
    ])
    const patch: Partial<Settings['switching']> = {}
    if ('thresholdPct' in fields) {
      const thresholdPct = nonNegativeNumber(fields['thresholdPct'], `${name}.thresholdPct`)
      if (thresholdPct > 100) return invalid(`${name}.thresholdPct`)
      patch.thresholdPct = thresholdPct
    }
    for (const key of ['autoSwitchSameVendor', 'autoContinueAtReset'] as const)
      if (key in fields) patch[key] = flag(fields[key], `${name}.${key}`)
    return patch
  },
  idleReaperMinutes: positiveInteger,
  tasksOnThisMac: (value, name) =>
    value === 'auto' ? value : nullable(positiveInteger)(value, name),
  notifications: (value, name) => {
    const toggles = exactRecord(value, name, NOTIFICATION_KINDS)
    const patch: Partial<Settings['notifications']> = {}
    for (const key of NOTIFICATION_KINDS)
      if (key in toggles) patch[key] = flag(toggles[key], `${name}.${key}`)
    return patch
  },
  chatTextSize: (value) => {
    if (!validChatTextSize(value))
      throw new Error(
        t('chatText.invalid', { min: CHAT_TEXT_MIN, max: CHAT_TEXT_MAX, step: CHAT_TEXT_STEP })
      )
    return value
  },
  shortcuts: (value) => {
    if (!validShortcuts(value, platform)) throw new Error(t('shortcuts.invalid'))
    return value
  },
  appearance: oneOf(APPEARANCES),
  cliNoticeClosed: nullable((value, name) => {
    const fields = exactRecord(value, name, ['claude', 'codex'])
    return {
      claude: nullable(text)(fields['claude'], `${name}.claude`),
      codex: nullable(text)(fields['codex'], `${name}.codex`)
    }
  }),
  expandedPreviousSessions: ids,
  sidebarCollapsed: flag,
  autoCleanup,
  keepAwake: oneOf(KEEP_AWAKE_MODES),
  lidClosed: oneOf(LID_CLOSED_CHOICES),
  summaryLanguage: nullable(oneOf(SUMMARY_LANGUAGES)),
  language: oneOf(APP_LANGUAGE_SETTINGS),
  mergePolicy: oneOf(MERGE_POLICIES),
  newSessionSkillFlowId: nullableId,
  compare: (value, name) => {
    const fields = exactRecord(value, name, ['agents', 'needsPreset', 'skillFlowId', 'maxAccounts'])
    const patch: Partial<Settings['compare']> = {}
    if ('agents' in fields) {
      const { agents } = fields
      if (!Array.isArray(agents) || !validDefaultAgents(agents)) return invalid(`${name}.agents`)
      patch.agents = agents.map((value, index) => agent(value, `${name}.agents.${index}`))
    }
    if ('needsPreset' in fields)
      patch.needsPreset = flag(fields['needsPreset'], `${name}.needsPreset`)
    if ('skillFlowId' in fields)
      patch.skillFlowId = nullableId(fields['skillFlowId'], `${name}.skillFlowId`)
    if ('maxAccounts' in fields) {
      const maxAccounts = ACCOUNT_LIMITS.find((limit) => limit === fields['maxAccounts'])
      if (maxAccounts === undefined) return invalid(`${name}.maxAccounts`)
      patch.maxAccounts = maxAccounts
    }
    return patch
  },
  keepAgentsUpdated: flag,
  strictHomeLinks: (value, name) => {
    const links = nonEmptyTexts(value, name)
    for (const link of links) {
      const problem = validateStrictLink(link)
      if (problem !== null) throw new Error(problem)
    }
    return links
  }
}

function isSetting(key: string): key is GeneralSetting {
  return Object.hasOwn(SETTINGS, key)
}

function setSetting<K extends GeneralSetting>(
  patch: SettingsPatch,
  key: K,
  value: unknown,
  name: string
): void {
  patch[key] = SETTINGS[key](value, `${name}.${key}`)
}

const settingsPatch: Check<SettingsPatch> = (value, name) => {
  const patch: SettingsPatch = {}
  for (const [key, field] of Object.entries(exactRecord(value, name, Object.keys(SETTINGS)))) {
    if (isSetting(key)) setSetting(patch, key, field, name)
  }
  return patch
}

const configModeInput: Check<ConfigModeInput> = (value, name) => {
  if (!isRecord(value)) return invalid(name)
  if (value.mode === 'shared') {
    exactRecord(value, name, ['mode'])
    return { mode: 'shared' }
  }
  const fields = exactRecord(value, name, ['mode', 'from'])
  if (fields.mode !== 'own') return invalid(`${name}.mode`)
  return { mode: 'own', from: oneOf(['base', 'empty'] as const)(fields.from, `${name}.from`) }
}

const spaceColor: Check<number> = (value, name) => (validSpaceColor(value) ? value : invalid(name))
const spaceLook: Check<SpaceLookValue> = (value, name) => {
  const look = exactRecord(value, name, ['icon', 'color'])
  return {
    icon: oneOf(SPACE_ICONS)(look.icon, name + '.icon'),
    color: spaceColor(look.color, name + '.color')
  }
}
const spacePatch: Check<Parameters<MolyApi['updateSpace']>[1]> = (value, name) => {
  const patch = exactRecord(value, name, ['name', 'icon', 'color', 'permissionPolicy'])
  const result: Parameters<MolyApi['updateSpace']>[1] = {}
  if ('name' in patch) result.name = text(patch.name, name + '.name')
  if ('icon' in patch) result.icon = oneOf(SPACE_ICONS)(patch.icon, name + '.icon')
  if ('color' in patch) result.color = spaceColor(patch.color, name + '.color')
  if ('permissionPolicy' in patch)
    result.permissionPolicy = policy(patch.permissionPolicy, `${name}.permissionPolicy`)
  return result
}

const createProject: Check<NewProjectInput> = (value, name) => {
  const input = exactRecord(value, name, [
    'parentPath',
    'name',
    'spaceId',
    'commitName',
    'commitEmail'
  ])
  const result: NewProjectInput = {
    parentPath: absolutePath(input.parentPath, `${name}.parentPath`),
    name: text(input.name, `${name}.name`),
    spaceId: id(input.spaceId, `${name}.spaceId`)
  }
  for (const key of ['commitName', 'commitEmail'] as const) {
    if (input[key] !== undefined) identityField(result, key, input[key], `${name}.${key}`)
  }
  return result
}

const newProject: Check<{ repoPath: string; spaceId: string }> = (value, name) => {
  const input = exactRecord(value, name, ['repoPath', 'spaceId'])
  return {
    repoPath: absolutePath(input['repoPath'], `${name}.repoPath`),
    spaceId: id(input['spaceId'], `${name}.spaceId`)
  }
}

const ticketUrl: Check<string> = (value, name) => {
  const url = text(value, name)
  return URL.parse(url)?.protocol === 'https:' ? url : invalid(name)
}
const rememberedSelection: Check<RememberedSelection> = (value, name) => {
  exactRecord(value, name, ['spaceId', 'sessionId', 'taskId'])
  return validSelection(value) ? value : invalid(name)
}

const browserUrl: Check<string> = (value, name) => {
  const url = text(value, name)
  return isBrowserUrl(url) ? url : invalid(name)
}
const ticket: Check<Ticket> = (value, name) => {
  const input = exactRecord(value, name, ['provider', 'id', 'title', 'url', 'body', 'state'])
  const provider = oneOf(TICKET_PROVIDERS)(input.provider, `${name}.provider`)
  const ticketId = text(input.id, `${name}.id`)
  const idPattern = {
    linear: /^[a-zA-Z][a-zA-Z0-9]*-[0-9]+$/,
    github: /^#[0-9]+$/,
    jira: JIRA_KEY
  }[provider]
  if (!idPattern.test(ticketId)) return invalid(`${name}.id`)
  return {
    provider,
    id: ticketId,
    title: nonEmptyText(input.title, `${name}.title`),
    url: ticketUrl(input.url, `${name}.url`),
    body: text(input.body, `${name}.body`),
    state: text(input.state, `${name}.state`)
  }
}

const ticketTask: Check<TicketTaskInput> = (value, name) => {
  const input = exactRecord(value, name, [
    'projectId',
    'ticket',
    'agent',
    'accountId',
    'skillFlowId'
  ])
  return {
    skillFlowId: optional(nullableId)(input.skillFlowId, `${name}.skillFlowId`),
    projectId: id(input.projectId, `${name}.projectId`),
    ticket: ticket(input.ticket, `${name}.ticket`),
    agent: agent(input.agent, `${name}.agent`),
    accountId: optional(id)(input.accountId, `${name}.accountId`)
  }
}

const scheduleInput: Check<ScheduleInput> = (value, name) => {
  const input = exactRecord(value, name, ['taskId', 'agent', 'prompt', 'days', 'time'])
  const days = input.days
  const time = input.time
  return {
    taskId: id(input.taskId, `${name}.taskId`),
    agent: agent(input.agent, `${name}.agent`),
    prompt: nonBlankText(input.prompt, `${name}.prompt`),
    days:
      Array.isArray(days) &&
      days.length > 0 &&
      new Set(days).size === days.length &&
      validDays(days)
        ? days.map(Number)
        : invalid(`${name}.days`),
    time: typeof time === 'string' && SCHEDULE_TIME.test(time) ? time : invalid(`${name}.time`)
  }
}

const newTask: Check<NewTaskInput> = (value, name) => {
  const input = exactRecord(value, name, [
    'projectId',
    'title',
    'agent',
    'accountId',
    'skillFlowId'
  ])
  return {
    skillFlowId: optional(nullableId)(input.skillFlowId, `${name}.skillFlowId`),
    projectId: id(input['projectId'], `${name}.projectId`),
    title: text(input['title'], `${name}.title`),
    accountId: optional(id)(input.accountId, `${name}.accountId`),
    agent: agent(input['agent'], `${name}.agent`)
  }
}

const comparedAgents: Check<ComparedAgent[]> = (value, name) => {
  if (!Array.isArray(value) || value.length < MIN_COMPARED || value.length > MAX_COMPARED)
    return invalid(name)
  const agents = value.map((item, index) => {
    const path = `${name}.${index}`
    const fields = exactRecord(item, path, ['agent', 'accountId'])
    return {
      agent: agent(fields.agent, `${path}.agent`),
      accountId: id(fields.accountId, `${path}.accountId`)
    }
  })
  return new Set(agents.map(({ agent }) => agent)).size === agents.length ? agents : invalid(name)
}

const comparison: Check<ComparisonInput> = (value, name) => {
  const input = exactRecord(value, name, ['projectId', 'title', 'text', 'skillFlowId', 'agents'])
  return {
    projectId: id(input.projectId, `${name}.projectId`),
    title: text(input.title, `${name}.title`),
    text: nonBlankText(input.text, `${name}.text`),
    skillFlowId: nullableId(input.skillFlowId, `${name}.skillFlowId`),
    agents: comparedAgents(input.agents, `${name}.agents`)
  }
}

const adoptTask: Check<AdoptTaskInput> = (value, name) => {
  const input = exactRecord(value, name, [
    'projectId',
    'title',
    'agent',
    'source',
    'accountId',
    'skillFlowId'
  ])
  const sourceName = `${name}.source`
  if (!isRecord(input['source'])) return invalid(sourceName)
  const kind = oneOf(['branch', 'worktree'] as const)(input['source']['kind'], `${sourceName}.kind`)
  const source = exactRecord(
    input['source'],
    sourceName,
    kind === 'branch' ? ['kind', 'branch'] : ['kind', 'branch', 'worktreePath']
  )
  const branch = id(source['branch'], `${sourceName}.branch`)
  return {
    skillFlowId: optional(nullableId)(input.skillFlowId, `${name}.skillFlowId`),
    projectId: id(input['projectId'], `${name}.projectId`),
    title: text(input['title'], `${name}.title`),
    accountId: optional(id)(input.accountId, `${name}.accountId`),
    agent: agent(input['agent'], `${name}.agent`),
    source:
      kind === 'branch'
        ? { kind, branch }
        : {
            kind,
            branch,
            worktreePath: absolutePath(source['worktreePath'], `${sourceName}.worktreePath`)
          }
  }
}

const newSession: Check<Parameters<MolyApi['createSession']>[0]> = (value, name) => {
  const input = exactRecord(value, name, ['taskId', 'agent', 'accountId'])
  return {
    taskId: id(input['taskId'], `${name}.taskId`),
    accountId: optional(id)(input.accountId, `${name}.accountId`),
    agent: agent(input['agent'], `${name}.agent`)
  }
}

const goalAction: Check<GoalAction> = (value, name) => {
  const action = exactRecord(value, name, ['type', 'objective'])
  const type = action['type']
  if (type === 'set') return { type, objective: text(action['objective'], `${name}.objective`) }
  if (!isOneOf(['clear', 'pause', 'resume'] as const, type)) return invalid(`${name}.type`)
  return action['objective'] === undefined ? { type } : invalid(`${name}.objective`)
}

const dollars: Check<number> = (value, name) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : invalid(name)
const orchestratorLimits: Check<OrchestratorLimits> = (value, name) => {
  const limits = exactRecord(value, name, ['goalLimitUsd', 'dayLimitUsd'])
  return {
    goalLimitUsd: nullable(dollars)(limits['goalLimitUsd'], `${name}.goalLimitUsd`),
    dayLimitUsd: nullable(dollars)(limits['dayLimitUsd'], `${name}.dayLimitUsd`)
  }
}

const loginOpts: Check<AccountLoginOptions> = (value, name) => {
  const opts = exactRecord(value, name, ['label', 'accountId', 'ghLogin'])
  return {
    label: optional(text)(opts['label'], `${name}.label`),
    accountId: optional(id)(opts['accountId'], `${name}.accountId`),
    ghLogin: optional(id)(opts['ghLogin'], `${name}.ghLogin`)
  }
}

const identityFields: { [K in keyof SpaceIdentity]: Check<SpaceIdentity[K]> } = {
  claudeAccountIds: ids,
  codexAccountIds: ids,
  grokAccountId: nullable(id),
  githubAccountId: nullable(id),
  linearAccountId: nullable(id),
  jiraAccountId: nullable(id),
  higgsfieldAccountId: nullable(id),
  commitName: nullable(nonEmptyText),
  commitEmail: nullable(nonEmptyText),
  sshKeyPath: nullable(nonEmptyText)
}
function identityField<K extends keyof SpaceIdentity>(
  target: Partial<SpaceIdentity>,
  key: K,
  value: unknown,
  name: string
): void {
  target[key] = identityFields[key](value, name)
}
const identity: Check<SpaceIdentity> = (value, name) => {
  const input = exactRecord(value, name, SPACE_IDENTITY_FIELDS)
  const result: Partial<SpaceIdentity> = {}
  for (const key of SPACE_IDENTITY_FIELDS) identityField(result, key, input[key], `${name}.${key}`)
  return { ...EMPTY_IDENTITY, ...result }
}
const overrides: Check<ProjectOverridesInput> = (value, name) => {
  const input = exactRecord(value, name, [...IDENTITY_FIELDS, 'mergePolicy', 'localMerge'])
  const result: ProjectOverridesInput = {}
  for (const key of IDENTITY_FIELDS) {
    if (input[key] !== undefined) identityField(result, key, input[key], `${name}.${key}`)
  }
  if ('mergePolicy' in input)
    result.mergePolicy = nullable(oneOf(MERGE_POLICIES))(input.mergePolicy, `${name}.mergePolicy`)
  if ('localMerge' in input)
    result.localMerge = nullable(oneOf(LOCAL_MERGE_POLICIES))(
      input.localMerge,
      `${name}.localMerge`
    )
  return result
}
const scope: Check<McpScope> = (value, name) => {
  const input = exactRecord(value, name, ['spaceId', 'projectId'])
  if (Object.keys(input).length !== 1) return invalid(name)
  return 'spaceId' in input
    ? { spaceId: id(input.spaceId, `${name}.spaceId`) }
    : { projectId: id(input.projectId, `${name}.projectId`) }
}
const server: Check<McpServerInput> = (value, name) => {
  if (!isRecord(value)) return invalid(name)
  const transport = oneOf(['http', 'stdio'] as const)(value.transport, `${name}.transport`)
  const input = exactRecord(
    value,
    name,
    transport === 'http'
      ? ['id', 'name', 'transport', 'url', 'headerName']
      : ['id', 'name', 'transport', 'command', 'args']
  )
  const base = { id: optional(id)(input.id, `${name}.id`), name: text(input.name, `${name}.name`) }
  return transport === 'http'
    ? {
        ...base,
        transport,
        url: text(input.url, `${name}.url`),
        headerName: optional(text)(input.headerName, `${name}.headerName`)
      }
    : {
        ...base,
        transport,
        command: text(input.command, `${name}.command`),
        args: optional((value, name) =>
          Array.isArray(value) ? value.map((item) => text(item, name)) : invalid(name)
        )(input.args, `${name}.args`)
      }
}
const stringRecord: Check<Record<string, string>> = (value, name) => {
  if (!isRecord(value)) return invalid(name)
  return Object.fromEntries(Object.entries(value).map(([key, value]) => [key, text(value, name)]))
}
// A bad entry is reported by its name, never by its value.
const secretValues: Check<Record<string, string>> = (value, name) => {
  if (!isRecord(value) || Object.keys(value).length > MAX_REQUESTED_SECRETS) return invalid(name)
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      boundedText(MAX_SECRET_NAME_CHARS)(key, name),
      boundedText(MAX_SECRET_VALUE_CHARS)(item, `${name}.${key}`)
    ])
  )
}
const mcpInput: Check<Parameters<MolyApi['saveMcpServer']>[0]> = (value, name) => {
  const input = exactRecord(value, name, ['server', 'secrets'])
  const secrets =
    input.secrets === undefined
      ? {}
      : exactRecord(input.secrets, `${name}.secrets`, ['header', 'env'])
  return {
    server: server(input.server, `${name}.server`),
    secrets: {
      header: optional(text)(secrets.header, `${name}.secrets.header`),
      env: optional(stringRecord)(secrets.env, `${name}.secrets.env`)
    }
  }
}
const overlay: Check<PluginOverlay> = (value, name) => {
  const input = exactRecord(value, name, ['enabled', 'disabled'])
  return {
    enabled: ids(input.enabled, `${name}.enabled`),
    disabled: ids(input.disabled, `${name}.disabled`)
  }
}

const previewRect: Check<PreviewRect> = (value, name) => {
  const fields = exactRecord(value, name, ['x', 'y', 'width', 'height'])
  return {
    x: finiteNumber(fields['x'], `${name}.x`),
    y: finiteNumber(fields['y'], `${name}.y`),
    width: nonNegativeNumber(fields['width'], `${name}.width`),
    height: nonNegativeNumber(fields['height'], `${name}.height`)
  }
}

const deletionTarget: Check<DeletionTarget> = (value, name) => {
  const fields = exactRecord(value, name, ['kind', 'id'])
  return {
    kind: oneOf(['task', 'project', 'space'] as const)(fields.kind, `${name}.kind`),
    id: id(fields.id, `${name}.id`)
  }
}

const configScope: Check<ConfigScope> = (value, name) => {
  if (!isRecord(value)) return invalid(name)
  const kind = oneOf(['base', 'space', 'account', 'project'] as const)(value.kind, `${name}.kind`)
  switch (kind) {
    case 'base':
      exactRecord(value, name, ['kind'])
      return { kind }
    case 'space':
      exactRecord(value, name, ['kind', 'spaceId'])
      return { kind, spaceId: id(value.spaceId, `${name}.spaceId`) }
    case 'account':
      exactRecord(value, name, ['kind', 'accountId'])
      return { kind, accountId: id(value.accountId, `${name}.accountId`) }
    case 'project':
      exactRecord(value, name, ['kind', 'projectId'])
      return { kind, projectId: id(value.projectId, `${name}.projectId`) }
  }
}

const targetScope: Check<TargetScope> = (value, name) => {
  const scope = configScope(value, name)
  return scope.kind === 'account' ? invalid(`${name}.kind`) : scope
}

const skillImportInput: Check<SkillImportInput> = (value, name) => {
  const input = exactRecord(value, name, ['kind', 'location'])
  return {
    kind: oneOf(['folder', 'git', 'zip'] as const)(input.kind, `${name}.kind`),
    location: text(input.location, `${name}.location`)
  }
}
const skillFlow: Check<StoredSkillFlow> = (value, name) => {
  const flow = skillFlowSchema.safeParse(value)
  return flow.success ? flow.data : invalid(name)
}
const skillPreset: Check<SkillPreset> = (value, name) => {
  const preset = skillPresetSchema.safeParse(value)
  return preset.success ? preset.data : invalid(name)
}

const skillTexts: Check<string[]> = (value, name) => {
  if (!Array.isArray(value) || value.length > 1000) return invalid(name)
  return value.map((entry, index) => text(entry, `${name}.${index}`))
}

const packRef: Check<PackRef> = (value, name) => {
  const fields = exactRecord(value, name, ['kind', 'source', 'skills'])
  const skills = fields.skills
  if (!Array.isArray(skills)) return invalid(`${name}.skills`)
  return {
    kind: oneOf(SKILL_PACK_KINDS)(fields.kind, `${name}.kind`),
    source: text(fields.source, `${name}.source`),
    skills: skills.map((skill: unknown, index) => {
      const field = `${name}.skills.${index}`
      const one = exactRecord(skill, field, ['name', 'path'])
      return { name: id(one.name, `${field}.name`), path: absolutePath(one.path, `${field}.path`) }
    })
  }
}

const PAYLOADS: { [M in MolyMethod]: Params<Parameters<MolyApi[M]>> } = {
  setOutsideAppsEnabled: [['enabled', flag]],
  connectOutsideApp: [
    ['kind', oneOf(['claude', 'chatgpt'] as const)],
    ['spaceId', id]
  ],
  disconnectOutsideApp: [['id', id]],
  higgsfieldStatus: [['id', id]],
  addHiggsfieldAccount: [],
  signInHiggsfieldAgain: [['id', id]],
  cancelHiggsfieldSignIn: [],
  removeHiggsfieldAccount: [['id', id]],
  loadMedia: [
    ['sessionId', id],
    ['media', higgsfieldMedia]
  ],
  tagSkills: [
    ['names', skillTexts],
    ['tag', text]
  ],
  renameSkillTag: [
    ['tag', text],
    ['replacement', (value, name) => (value === null ? null : text(value, name))]
  ],
  removeLibrarySkills: [['names', skillTexts]],
  exportSkillZip: [['names', skillTexts]],
  saveSkillPreset: [['preset', skillPreset]],
  deleteSkillPreset: [['id', id]],
  saveSkillFlow: [['flow', skillFlow]],
  deleteSkillFlow: [['id', id]],
  reorderSkillPresets: [['ids', skillTexts]],
  applySkillPreset: [
    ['id', id],
    ['targetIds', skillTexts],
    ['enabled', flag]
  ],
  placeSkills: [
    ['names', skillTexts],
    ['targetIds', skillTexts]
  ],
  renameSkillCopy: [
    ['path', absolutePath],
    ['name', id]
  ],
  undoSkillRename: [
    ['path', absolutePath],
    [
      'previous',
      (value, name) => {
        const fields = exactRecord(value, name, ['name', 'folder'])
        return {
          name: id(fields.name, `${name}.name`),
          folder: id(fields.folder, `${name}.folder`)
        }
      }
    ]
  ],
  freeOldPluginVersions: [['pluginId', id]],
  planPackDeletion: [['pack', packRef]],
  deletePack: [['pack', packRef]],
  putBackPack: [['id', id]],
  setPlaceSkills: [
    ['scope', targetScope],
    ['names', skillTexts],
    ['plugin', nullableId],
    ['on', flag]
  ],
  listConfigScopes: [],
  readConfig: [
    ['scope', configScope],
    ['vendor', configVendor]
  ],
  replaceForeignSkill: [
    ['targetId', id],
    ['key', text]
  ],
  beginAdoptRun: [],
  endAdoptRun: [],
  adoptSkill: [
    ['targetId', id],
    ['key', text]
  ],
  placeSkill: [
    ['name', text],
    ['targetId', id],
    ['replace', flag]
  ],
  removeSkill: [
    ['name', text],
    ['targetId', id],
    ['discardEdit', optional(flag)]
  ],
  readSkillEdits: [
    ['name', text],
    ['targetId', id]
  ],
  saveSkillEdits: [
    ['name', text],
    ['targetId', id]
  ],
  refreshSkill: [['name', text]],
  readSkillRequests: [],
  resolveSkillRequest: [
    ['id', id],
    ['allow', flag]
  ],
  readSkills: [],
  readSkillsCache: [],
  peekSkillsCache: [],
  refreshSkills: [],
  readSkillUsageCache: [],
  refreshSkillUsage: [],
  readTidyKept: [],
  keepTidyPack: [
    ['placeKey', id],
    ['packId', id],
    ['skills', skillTexts]
  ],
  forgetTidyPack: [
    ['placeKey', id],
    ['packId', id]
  ],
  readSkillBackup: [],
  configureSkillBackup: [['remote', text]],
  backUpSkills: [],
  restoreSkillBackup: [['id', text]],
  readSkillUpdates: [],
  checkSkillUpdates: [],
  updateSkill: [['name', text]],
  setSkillUpdateMode: [['mode', oneOf(SKILL_UPDATE_MODES)]],
  readSkillDetail: [['name', text]],
  readSkillFiles: [['name', text]],
  readSkillActivity: [['name', optional(text)]],
  openSkillInEditor: [['name', text]],
  readProjectSkills: [['projectId', id]],
  createProjectSkill: [
    ['projectId', id],
    ['name', text],
    ['description', text]
  ],
  openProjectSkill: [
    ['projectId', id],
    ['name', text],
    ['taskId', nullableId]
  ],
  pickSkillSource: [['pick', oneOf(SKILL_SOURCE_PICKS)]],
  inspectSkillSource: [['input', skillImportInput]],
  addSkills: [
    ['input', skillImportInput],
    ['names', skillTexts],
    ['targetIds', skillTexts]
  ],
  setPreviewDevice: [
    ['sessionId', id],
    ['device', nullable(oneOf(DEVICE_IDS))]
  ],
  setPreviewColorScheme: [
    ['sessionId', id],
    ['scheme', nullable(oneOf(PREVIEW_SCHEMES))]
  ],
  openPreviewInBrowser: [['sessionId', id]],
  getPreviews: [],
  openPreview: [['sessionId', id]],
  closePreview: [['sessionId', id]],
  readWorkChecks: [['sessionId', id]],
  searchConversations: [
    ['spaceId', id],
    ['query', boundedText(2000)]
  ],
  readCommandCounts: [],
  readSkillFlowTotals: [],
  fixRemarkAnyway: [
    ['sessionId', id],
    ['itemId', id],
    ['findingId', id]
  ],
  dismissWorkLook: [
    ['sessionId', id],
    ['itemId', id]
  ],
  runWorkStepAgain: [
    ['sessionId', id],
    ['itemId', id],
    ['step', id]
  ],
  skipWorkStep: [
    ['sessionId', id],
    ['itemId', id],
    ['step', id]
  ],
  unskipWorkStep: [
    ['sessionId', id],
    ['itemId', id],
    ['step', id]
  ],
  closeWorkItem: [
    ['sessionId', id],
    ['itemId', id]
  ],
  reopenWorkItem: [
    ['sessionId', id],
    ['itemId', id]
  ],
  editSkillFlow: [
    ['sessionId', id],
    ['skills', skillTexts]
  ],
  turnOffSkillFlow: [['sessionId', id]],
  restoreWorkTools: [['sessionId', id]],
  checkUncheckedChanges: [['sessionId', id]],
  navigatePreview: [
    ['sessionId', id],
    ['input', text]
  ],
  previewHistory: [
    ['sessionId', id],
    ['action', oneOf(PREVIEW_HISTORY_ACTIONS)]
  ],
  capturePreview: [['sessionId', id]],
  setPreviewBounds: [
    ['sessionId', id],
    ['rect', nullable(previewRect)]
  ],
  detachPreview: [['sessionId', id]],
  dockPreview: [['sessionId', id]],
  updateSpaceIdentity: [
    ['spaceId', id],
    ['identity', identity]
  ],
  // An invalid field is reported by name, never by value; the service says why a value is refused.
  saveProjectSecret: [
    ['projectId', id],
    ['name', boundedText(MAX_SECRET_NAME_CHARS)],
    ['value', boundedText(MAX_SECRET_VALUE_CHARS)]
  ],
  removeProjectSecret: [
    ['projectId', id],
    ['name', boundedText(MAX_SECRET_NAME_CHARS)]
  ],
  projectSecretStatus: [['projectId', id]],
  readSecretRequests: [],
  resolveSecretRequest: [
    ['id', id],
    ['values', nullable(secretValues)]
  ],
  updateProjectOverrides: [
    ['projectId', id],
    ['overrides', overrides]
  ],
  linearSetup: [['spaceId', id]],
  jiraSetup: [['spaceId', id]],
  setJiraFilter: [
    ['spaceId', id],
    ['filter', nullable(text)]
  ],
  removeLinearAccount: [['id', id]],
  addLinearAccount: [['key', credentialText]],
  removeJiraAccount: [['id', id]],
  addJiraAccount: [
    ['site', credentialText],
    ['email', credentialText],
    ['token', credentialText]
  ],
  saveMcpServer: [['input', mcpInput]],
  removeMcpServer: [['serverId', id]],
  mcpSecretStatus: [['serverId', id]],
  scanMcpImports: [],
  importMcpServers: [
    ['spaceId', id],
    ['keys', ids]
  ],
  assignMcpServer: [
    ['scope', scope],
    ['serverId', id],
    ['on', flag]
  ],
  listPlugins: [['spaceId', optional(id)]],
  setSpacePlugins: [
    ['spaceId', id],
    ['overlay', overlay]
  ],
  pickSshKey: [],
  getTheme: [],
  getAbout: [],
  getSystemLocale: [],
  softRestart: [],
  quitApp: [],
  exportDiagnostics: [],
  showDiagnostics: [['path', absolutePath]],
  goBackToPrevious: [],
  installedVersion: [],
  releaseUpdate: [],
  checkReleaseUpdate: [],
  readyUpdate: [],
  retryMolyUpdate: [],
  postponeMolyUpdate: [['offer', id]],
  closeMolyUpdatedCard: [],
  setUnsentDraft: [['present', flag]],
  getState: [],
  getLimits: [],
  getTestProgress: [],
  refreshLimits: [['limitId', id]],
  readLimitHistory: [['accountId', id]],
  hideWindow: [],
  putLidBack: [],
  sleepSwitchAllowed: [],
  allowSleepSwitch: [],
  removeSleepSwitch: [],
  getPendingAttention: [],
  createSpace: [
    ['name', text],
    ['look', optional(spaceLook)]
  ],
  renameSession: [
    ['sessionId', id],
    ['name', text]
  ],
  renameProject: [
    ['projectId', id],
    ['name', text]
  ],
  reorderSidebar: [
    ['kind', oneOf(SIDEBAR_KINDS)],
    ['id', id],
    ['targetId', id],
    ['position', oneOf(['before', 'after'] as const)]
  ],
  moveProject: [
    ['projectId', id],
    ['spaceId', id]
  ],
  readClipboardFile: [],
  rememberClipboardImage: [['key', id]],
  peekClipboardImage: [],
  readClipboardImage: [['key', id]],
  pickRepo: [],
  projectLocation: [],
  pickProjectParent: [['parentPath', absolutePath]],
  checkProjectFolder: [
    ['parentPath', absolutePath],
    ['name', text]
  ],
  gitCommitAuthor: [],
  createProject: [['input', createProject]],
  addProject: [['input', newProject]],
  listTickets: [
    ['projectId', id],
    [
      'options',
      optional((value, name) => {
        const input = exactRecord(value, name, ['allGithub', 'githubOnly'])
        return {
          allGithub: optional(flag)(input.allGithub, `${name}.allGithub`),
          githubOnly: optional(flag)(input.githubOnly, `${name}.githubOnly`)
        }
      })
    ]
  ],
  createTaskFromTicket: [['input', ticketTask]],
  openExternal: [['url', browserUrl]],
  openStorage: [],
  showStorageFolder: [['key', oneOf(STORAGE_KEYS)]],
  freeStorage: [['requests', freeRequests]],
  createTask: [['input', newTask]],
  startComparison: [['input', comparison]],
  pickComparison: [
    ['comparisonId', id],
    ['agent', agent]
  ],
  rejectComparison: [['comparisonId', id]],
  finishComparison: [['comparisonId', id]],
  refreshComparison: [['comparisonId', id]],
  removeComparison: [['comparisonId', id]],
  adoptTask: [['input', adoptTask]],
  getTaskBase: [['projectId', id]],
  listTaskSources: [['projectId', id]],
  cleanupTask: [['taskId', id]],
  removeTask: [['taskId', id]],
  getOrchestrator: [['projectId', id]],
  listOrchestrators: [],
  getOrchestratorArchivedDay: [
    ['projectId', id],
    ['day', archiveDay]
  ],
  addOrchestratorGoal: [
    ['projectId', id],
    ['text', boundedText(MAX_GOAL_CHARS)]
  ],
  acceptOrchestratorTask: [
    ['projectId', id],
    ['taskId', id],
    ['setAsideFor', optional(id)]
  ],
  closeUnchangedOrchestratorTask: [
    ['projectId', id],
    ['taskId', id]
  ],
  sendBackUnchangedOrchestratorTask: [
    ['projectId', id],
    ['taskId', id]
  ],
  undoOrchestratorMerge: [
    ['projectId', id],
    ['taskId', id],
    ['revert', flag]
  ],
  retryOrchestratorTask: [
    ['projectId', id],
    ['taskId', id]
  ],
  orchestratorTaskPutAside: [
    ['projectId', id],
    ['taskId', id]
  ],
  cancelOrchestratorGoal: [
    ['projectId', id],
    ['goalId', id]
  ],
  holdOrchestratorGoal: [
    ['projectId', id],
    ['goalId', id]
  ],
  moveOrchestratorGoal: [
    ['projectId', id],
    ['goalId', id],
    ['move', goalMove]
  ],
  resumeOrchestratorGoal: [
    ['projectId', id],
    ['goalId', id]
  ],
  resumeAllOrchestratorGoals: [['projectId', id]],
  resumeOrchestratorTask: [
    ['projectId', id],
    ['taskId', id]
  ],
  deleteOrchestratorTask: [
    ['projectId', id],
    ['taskId', id]
  ],
  clearOrchestratorPutAside: [['projectId', id]],
  deleteOrchestratorForgottenAside: [
    ['projectId', id],
    ['taskIds', ids]
  ],
  keepOrchestratorAside: [['projectId', id]],
  decideOrchestratorLesson: [
    ['projectId', id],
    ['lessonId', id],
    ['kept', flag]
  ],
  restoreOrchestrator: [['projectId', id]],
  runAllTestsAgain: [['projectId', id]],
  stopAllTests: [['projectId', id]],
  startOrchestratorOver: [['projectId', id]],
  handToOrchestrator: [
    ['sessionId', id],
    ['way', handOverWay],
    ['built', flag]
  ],
  giveReplyToOrchestrator: [
    ['sessionId', id],
    ['reply', nonBlankText]
  ],
  openFolderAccessSettings: [
    ['sessionId', id],
    ['noticeId', id]
  ],
  askFolderAccessAgain: [
    ['sessionId', id],
    ['noticeId', id]
  ],
  openOrchestrator: [['projectId', id]],
  approveOrchestratorPlan: [
    ['projectId', id],
    ['goalId', id]
  ],
  editOrchestratorPlan: [
    ['projectId', id],
    ['edit', planEdit]
  ],
  planOrchestratorGoalAgain: [
    ['projectId', id],
    ['goalId', id]
  ],
  holdOrchestratorPlan: [
    ['projectId', id],
    ['goalId', id]
  ],
  resolveOrchestratorStop: [
    ['projectId', id],
    ['stopId', id],
    ['approved', flag]
  ],
  answerOrchestratorQuestion: [
    ['projectId', id],
    ['questionId', id],
    ['answer', nonEmptyText]
  ],
  changeOrchestratorSettings: [
    ['projectId', id],
    ['settings', orchestratorSettingsChange]
  ],
  setOrchestratorTakesWorkFrom: [
    ['projectId', id],
    ['source', oneOf(WORK_SOURCES)]
  ],
  setOrchestratorLinearLabel: [
    ['projectId', id],
    ['label', nonEmptyText]
  ],
  setOrchestratorLimits: [
    ['projectId', id],
    ['limits', orchestratorLimits]
  ],
  setOrchestratorFastMode: [
    ['projectId', id],
    ['choice', oneOf(FAST_MODE_CHOICES)]
  ],
  readWorkDestination: [['projectId', id]],
  readTaskTestCommands: [['projectId', id]],
  readFullRunSteps: [['projectId', id]],
  readSetupCommand: [['projectId', id]],
  readIsMolyLabSource: [['projectId', id]],
  projectHasRemote: [['projectId', id]],
  readLocalMerge: [['sessionId', id]],
  mergeIntoLocal: [
    ['sessionId', id],
    ['always', flag]
  ],
  hideLocalMerge: [['taskId', id]],
  undoLocalMerge: [['taskId', id]],
  notNowLocalMerge: [['taskId', id]],
  giveLocalMergeToOrchestrator: [
    ['sessionId', id],
    ['way', handOverWay]
  ],
  askSessionToFix: [['sessionId', id]],
  askToCommit: [['sessionId', id]],
  stopLocalMergeFix: [['taskId', id]],
  saveLocalMergePatch: [['taskId', id]],
  openProjectFolder: [['projectId', id]],
  deletionPreview: [['target', deletionTarget]],
  deleteTarget: [
    ['target', deletionTarget],
    ['seenFingerprint', nonEmptyText]
  ],
  createSession: [['input', newSession]],
  archiveSession: [['sessionId', id]],
  restoreSession: [['sessionId', id]],
  forkSession: [
    ['sessionId', id],
    ['turnId', id]
  ],
  clearPreviousSessions: [['taskId', id]],
  saveSchedule: [['input', scheduleInput]],
  removeSchedule: [['taskId', id]],
  resumeSchedule: [['taskId', id]],
  runScheduleNow: [['taskId', id]],
  removeSession: [['sessionId', id]],
  openSession: [['sessionId', id]],
  restartSession: [['sessionId', id]],
  dismissSwitchOffer: [['sessionId', id]],
  resumeNow: [['sessionId', id]],
  resumeQuitWork: [['sessionId', optional(id)]],
  answerSpaceSwitchOffer: [
    ['sessionId', id],
    ['offerId', id],
    ['move', flag]
  ],
  switchAccount: [
    ['sessionId', id],
    ['toAccountId', id],
    ['stopWork', flag]
  ],
  transferToVendor: [
    ['sessionId', id],
    ['vendor', agent]
  ],
  getSessionIdentity: [['sessionId', id]],
  dismissQuickReplies: [
    ['sessionId', id],
    ['id', id]
  ],
  sendQuickReply: [
    ['sessionId', id],
    ['id', id],
    [
      'choice',
      (value, name) => (Array.isArray(value) && value.every(isIndex) ? value : invalid(name))
    ]
  ],
  sendPrompt: [
    ['sessionId', id],
    ['text', text],
    ['images', optional(promptImages)]
  ],
  retryFailedTurn: [
    ['sessionId', id],
    ['failedTurnId', id]
  ],
  controlGoal: [
    ['sessionId', id],
    ['action', goalAction]
  ],
  cancel: [['sessionId', id]],
  setPromptEditing: [
    ['sessionId', id],
    ['id', id],
    ['editing', flag]
  ],
  editPrompt: [
    ['sessionId', id],
    ['id', id],
    ['text', text]
  ],
  sendQueuedMessage: [
    ['sessionId', id],
    ['id', id]
  ],
  deletePrompt: [
    ['sessionId', id],
    ['id', id]
  ],
  movePrompt: [
    ['sessionId', id],
    ['id', id],
    ['beforeId', nullableId]
  ],
  steerPrompt: [
    ['sessionId', id],
    ['id', id]
  ],
  stopBackground: [
    ['sessionId', id],
    ['sessionIds', ids],
    ['taskIds', ids]
  ],
  askTask: [
    ['sessionId', id],
    ['taskId', id]
  ],
  taskOutput: [
    ['sessionId', id],
    ['taskId', id]
  ],
  respondPermission: [
    ['requestId', id],
    ['optionId', nullableId]
  ],
  denyWithReason: [
    ['sessionId', id],
    ['requestId', id],
    ['text', text],
    ['images', optional(promptImages)]
  ],
  compact: [
    ['sessionId', id],
    [
      'options',
      optional((value, name) => {
        const options = exactRecord(value, name, ['mode'])
        return {
          mode: oneOf(COMPACT_MODES)(options.mode, `${name}.mode`)
        }
      })
    ]
  ],
  readHandover: [['file', absolutePath]],
  writeHandover: [
    ['file', absolutePath],
    ['text', text]
  ],
  markSeen: [['sessionId', id]],
  setOption: [
    ['sessionId', id],
    ['configId', id],
    ['value', id]
  ],
  getOptions: [['sessionId', id]],
  getCliCheck: [],
  runSelfCheck: [],
  getCliUpdates: [],
  checkCliUpdates: [],
  updateCli: [['agent', updatableAgent]],
  postponeCliUpdate: [['agent', updatableAgent]],
  installCli: [['agent', agent]],
  rememberSelection: [['selection', rememberedSelection]],
  forgetOpenedChat: [['sessionId', id]],
  setShortcutRecording: [['recording', flag]],
  updateSettings: [['patch', settingsPatch]],
  setStrictMode: [
    ['spaceId', id],
    ['on', flag]
  ],
  probeStrictHome: [['spaceId', id]],
  setConfigMode: [
    ['spaceId', id],
    ['input', configModeInput]
  ],
  updateSpace: [
    ['spaceId', id],
    ['patch', spacePatch]
  ],
  availableGhLogins: [],
  startAccountLogin: [
    ['kind', accountKind],
    ['opts', loginOpts]
  ],
  cancelAccountLogin: [['loginId', id]],
  openAccountLoginPage: [['loginId', id]],
  submitAccountLoginCode: [
    ['loginId', id],
    [
      'code',
      (value, name) => {
        const code = text(value, name)
        return code.length <= 4096 ? code : invalid(name)
      }
    ]
  ],
  setAccountWindowStart: [
    ['id', id],
    ['enabled', flag]
  ],
  freezeAccount: [
    ['id', id],
    [
      'freeze',
      (value, name) => {
        const fields = exactRecord(value, name, ['spaceId', 'until'])
        return {
          spaceId: nullableId(fields.spaceId, `${name}.spaceId`),
          until: nullable(isoTime)(fields.until, `${name}.until`)
        }
      }
    ]
  ],
  unfreezeAccount: [['id', id]],
  renameAccount: [
    ['vendor', agent],
    ['id', id],
    ['name', text]
  ],
  removeAccount: [
    ['kind', accountKind],
    ['id', id]
  ],
  checkAccounts: [],
  offerStar: [],
  starShown: [['scene', oneOf(STAR_SCENES)]],
  giveStar: [['accountId', id]],
  getPins: [['sessionId', id]],
  setFrontendOpen: [
    ['sessionId', id],
    ['open', flag]
  ],
  setPickerMode: [
    ['sessionId', id],
    ['mode', nullable(oneOf(PICKER_MODES))]
  ],
  pinPage: [['sessionId', id]],
  setFrozen: [
    ['sessionId', id],
    ['frozen', flag]
  ],
  setActivePin: [
    ['sessionId', id],
    ['pinId', nullable(id)]
  ],
  removePin: [
    ['sessionId', id],
    ['pinId', id]
  ],
  clearPins: [['sessionId', id]],
  sendFrontendBatch: [
    ['sessionId', id],
    ['input', batchInput]
  ],
  revertAgentTurn: [
    ['taskId', id],
    ['turnId', id]
  ],
  previewRestore: [
    ['taskId', id],
    ['turnId', id],
    ['point', restorePoint]
  ],
  restoreFiles: [
    ['taskId', id],
    ['turnId', id],
    ['point', restorePoint]
  ],
  undoRestore: [
    ['taskId', id],
    ['restoreId', id]
  ],
  inspectPin: [
    ['sessionId', id],
    ['pinId', id]
  ],
  previewEdit: [
    ['sessionId', id],
    ['pinId', id],
    ['edit', styleEdit]
  ],
  cancelEdit: [['sessionId', id]],
  applyEdit: [['sessionId', id]],
  undoEdit: [['sessionId', id]],
  sendEditToAgent: [['sessionId', id]],
  sendConsoleErrors: [['sessionId', id]],
  dismissConsoleErrors: [['sessionId', id]]
}

// The arguments of a renderer request, checked against what the method takes; anything else is
// refused before it reaches a service.
export function parsePayload(method: MolyMethod, args: unknown[]): unknown[] {
  const params = PAYLOADS[method]
  try {
    if (args.length > params.length) invalid('arguments')
    return params.map(([name, check], index) => check(args[index], name))
  } catch (error) {
    if (error instanceof InvalidField) {
      throw new Error(t('errors.ipc.invalid', { method, name: error.field }), { cause: error })
    }
    throw error
  }
}
