import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type RefObject
} from 'react'
import type {
  About,
  AppState,
  FilesInTheWay,
  PendingPrompt,
  ReleaseUpdate,
  Session,
  SessionWork,
  TicketSourceSetup,
  WorkChecks
} from '../../shared/types'
import { boardModel, type BoardModel } from './board-model'
import { errorMessage } from './format'
import { moveMenuFocus } from './menu-keys'
import { fittedWidth, placeMenu, type MenuPlacement } from './popover-placement'
import { visibleNeedsYou } from './needs-you'
import { boardPulls, type BoardPulls } from './pull-requests'
import type { FlowEvidence } from './skill-flow-item'
import { run, useMoly } from './store'

const CLOCK_MS = 30_000

export function useNow(intervalMs = CLOCK_MS): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), intervalMs)
    return () => clearInterval(timer)
  }, [intervalMs])
  return now
}

const NO_SESSIONS: Session[] = []
const NO_PROMPTS: PendingPrompt[] = []

// What the builder's open steps are judged on, with a clock of its own that ticks once a minute.
export function useFlowEvidence(builder: Session): FlowEvidence
export function useFlowEvidence(builder: Session | undefined): FlowEvidence | null
export function useFlowEvidence(builder: Session | undefined): FlowEvidence | null {
  const sessions = useMoly((store) => store.state?.sessions ?? NO_SESSIONS)
  const pendingPrompts = useMoly((store) => store.state?.pendingPrompts ?? NO_PROMPTS)
  const now = useNow(60_000).getTime()
  return builder ? { sessions, pendingPrompts, builder, now } : null
}

export function useBoardModel(state: AppState, lastLine: Record<string, string>): BoardModel {
  const requests = useMoly((store) => store.requests)
  const quickReplies = useMoly((store) => store.quickReplies)
  const background = useMoly((store) => store.background)
  const hidden = useMoly((store) => store.hiddenResults)
  const orchestrators = useMoly((store) => store.orchestrators)
  return useMemo(
    () =>
      visibleNeedsYou(
        boardModel(state, { requests, quickReplies, lastLine, background, orchestrators }),
        hidden
      ),
    [state, requests, quickReplies, lastLine, background, orchestrators, hidden]
  )
}

export function useBoardPulls(state: AppState): BoardPulls {
  const view = useMoly((store) => store.pullRequests)
  const hidden = useMoly((store) => store.hiddenResults)
  return useMemo(() => boardPulls(state, view, hidden), [state, view, hidden])
}

// What the checks of a session's work reported, read again whenever its work moves on.
export function useWorkChecks(
  sessionId: string | undefined,
  work: SessionWork | undefined
): { checks: WorkChecks | undefined; failure: string | null } {
  const [checks, setChecks] = useState<WorkChecks>()
  const [failure, setFailure] = useState<string | null>(null)
  const revision = JSON.stringify(work)
  useEffect(() => {
    if (!sessionId) return
    let current = true
    window.moly.readWorkChecks(sessionId).then(
      (read) => {
        if (!current) return
        setChecks(read)
        setFailure(null)
      },
      (error: unknown) => {
        if (current) setFailure(errorMessage(error))
      }
    )
    return () => {
      current = false
    }
  }, [sessionId, revision])
  return { checks, failure }
}

const openPopovers: HTMLElement[] = []

export function usePopover<T extends HTMLElement>(): {
  open: boolean
  setOpen: (open: boolean) => void
  ref: RefObject<T | null>
} {
  const [open, setOpen] = useState(false)
  const ref = useRef<T>(null)
  useEffect(() => {
    const element = ref.current
    if (!open || !element) return
    openPopovers.push(element)
    const trigger = element.querySelector<HTMLElement>('[aria-expanded="true"]')
    const onPointer = (event: MouseEvent): void => {
      if (event.target instanceof Node && !ref.current?.contains(event.target)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent): void => {
      if (openPopovers.at(-1) !== element) return
      if (event.key === 'Escape') {
        event.preventDefault()
        setOpen(false)
        trigger?.focus()
      } else moveMenuFocus(element, event)
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      openPopovers.splice(openPopovers.indexOf(element), 1)
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  return { open, setOpen, ref }
}

// A popover menu fixed to the window by its trigger, so no scrolling parent clips it. Fixed holds
// only while no ancestor is a containing block (transform, filter, contain, container-type).
// A scroll event can land a frame after the click that opened the menu, so a scroll closes it only
// when it moved the anchor; a resize always does.
export function useAnchoredMenu(
  width: number,
  contextAnchor?: RefObject<HTMLElement | null>
): {
  open: boolean
  setOpen: (open: boolean) => void
  ref: RefObject<HTMLDivElement | null>
  trigger: RefObject<HTMLButtonElement | null>
  menu: RefObject<HTMLDivElement | null>
  style: CSSProperties
} {
  const { open, setOpen, ref } = usePopover<HTMLDivElement>()
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const [placement, setPlacement] = useState<MenuPlacement | null>(null)
  useLayoutEffect(() => {
    const from = trigger.current?.getClientRects().length ? trigger.current : contextAnchor?.current
    const list = menu.current
    if (!open || !from || !list) return
    const placedAt = from.getBoundingClientRect()
    setPlacement(
      placeMenu(
        placedAt,
        { width, height: list.scrollHeight },
        { width: window.innerWidth, height: window.innerHeight }
      )
    )
    const close = (): void => setOpen(false)
    const onScroll = (event: Event): void => {
      if (!(event.target instanceof Node) || !event.target.contains(from)) return
      const now = from.getBoundingClientRect()
      if (now.top !== placedAt.top || now.left !== placedAt.left) close()
    }
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', close)
      setPlacement(null)
    }
  }, [open, setOpen, width, contextAnchor])
  const style: CSSProperties = placement
    ? { position: 'fixed', ...placement }
    : {
        position: 'fixed',
        visibility: 'hidden',
        top: 0,
        left: 0,
        width: fittedWidth(width, window.innerWidth)
      }
  return { open, setOpen, ref, trigger, menu, style }
}

export function useAbout(): About | null {
  const [about, setAbout] = useState<About | null>(null)
  useEffect(() => {
    run(window.moly.getAbout().then(setAbout))
  }, [])
  return about
}

// An event that lands before the first read is newer, so the read never replaces it.
export function useReleaseUpdate(): ReleaseUpdate | null {
  const [update, setUpdate] = useState<ReleaseUpdate | null>(null)
  useEffect(() => {
    const off = window.moly.onEvent((event) => {
      if (event.type === 'release-update') setUpdate(event.update)
    })
    run(window.moly.releaseUpdate().then((read) => setUpdate((known) => known ?? read)))
    return off
  }, [])
  return update
}

// Checks a space's ticket source again whenever `key` changes; loading lasts until the reply for
// the current key arrives, and a failed check keeps the last result beside its error.
export function useSetupCheck(
  check: (spaceId: string) => Promise<TicketSourceSetup>,
  spaceId: string,
  key: string
): { setup: TicketSourceSetup | null; loading: boolean; error: string | null } {
  const [result, setResult] = useState<{
    key: string
    setup: TicketSourceSetup | null
    error: string | null
  } | null>(null)
  const current = `${spaceId}\n${key}`
  useEffect(() => {
    let active = true
    check(spaceId).then(
      (setup) => {
        if (active) setResult({ key: current, setup, error: null })
      },
      (failure: unknown) => {
        if (active)
          setResult((last) => ({
            key: current,
            setup: last?.setup ?? null,
            error: errorMessage(failure)
          }))
      }
    )
    return () => {
      active = false
    }
  }, [check, spaceId, current])
  return {
    setup: result?.setup ?? null,
    loading: result?.key !== current,
    error: result?.key === current ? result.error : null
  }
}

export const COPY_FEEDBACK_MS = 1500

export function useCopyFeedback(): {
  feedback: { value: string; status: 'copied' | 'failed' } | null
  copy: (value: string) => Promise<void>
} {
  const [feedback, setFeedback] = useState<{
    value: string
    status: 'copied' | 'failed'
  } | null>(null)
  useEffect(() => {
    if (feedback?.status !== 'copied') return
    const timer = setTimeout(() => setFeedback(null), COPY_FEEDBACK_MS)
    return () => clearTimeout(timer)
  }, [feedback])
  const copy = async (value: string): Promise<void> => {
    setFeedback(null)
    try {
      await navigator.clipboard.writeText(value)
      setFeedback({ value, status: 'copied' })
    } catch {
      setFeedback({ value, status: 'failed' })
    }
  }
  return { feedback, copy }
}

export interface Acceptance {
  accepting: boolean
  failure: string | null
  inTheWay: FilesInTheWay | null
  accept: (setAsideFor?: string) => void
  cancel: () => void
}

// Accept of one task, which may stop on files outside git in the way of the task or of a task it
// depends on; the author then sets them aside for that task, or cancels.
export function useAccept(projectId: string, taskId: string): Acceptance {
  const [accepting, setAccepting] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const [inTheWay, setInTheWay] = useState<FilesInTheWay | null>(null)
  const accept = (setAsideFor?: string): void => {
    setAccepting(true)
    setFailure(null)
    window.moly
      .acceptOrchestratorTask(projectId, taskId, setAsideFor)
      .then(setInTheWay)
      .catch((error: unknown) => {
        setInTheWay(null)
        setFailure(errorMessage(error))
      })
      .finally(() => setAccepting(false))
  }
  return { accepting, failure, inTheWay, accept, cancel: () => setInTheWay(null) }
}
