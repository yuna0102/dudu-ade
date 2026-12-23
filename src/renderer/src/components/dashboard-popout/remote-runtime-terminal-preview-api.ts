/* eslint-disable max-lines -- Why: one stream's opening, loss and reopening share state that must change together. */
import { createBrowserUuid } from '@/lib/browser-uuid'
import { takeCurrentTerminalDeliveryCredit } from '@/lib/pane-manager/terminal-delivery-credit'
import { getRemoteRuntimeTerminalMultiplexer } from '@/runtime/remote-runtime-terminal-multiplexer'
import type {
  RemoteRuntimeMultiplexedTerminal,
  RemoteRuntimeMultiplexedTerminalCallbacks
} from '@/runtime/remote-runtime-terminal-multiplexer-types'
import { reportUnsentInput } from './report-unsent-input'
import { createRemotePreviewInput, type RemotePreviewInput } from './remote-preview-input'
import { onRemotePreviewRecoveryTrigger } from './remote-preview-recovery-triggers'
import { parseRemoteRuntimePtyId } from '../../../../shared/remote-runtime/remote-runtime-pty-id'
import type {
  TerminalPreviewConnectResult,
  TerminalPreviewDataPayload,
  TerminalPreviewReplayChunk
} from '../../../../shared/terminal-preview'

type TerminalPreviewApi = typeof window.api.terminalPreview

export type TerminalPreviewConnection = {
  state: 'live' | 'recovering'
  heldChars: number
  needsDecision: boolean
  unconfirmedChars: number
  /** A phone holds this terminal's keyboard, so the host drops desktop typing. */
  phoneTyping: boolean
}

/** A preview of a paired host's terminal also reports its link; local previews have none to lose. */
export type TerminalPreviewClient = TerminalPreviewApi & {
  onConnection?: (callback: (connection: TerminalPreviewConnection) => void) => () => void
  resolveHeldInput?: (decision: 'send' | 'discard') => void
  dismissUnconfirmedInput?: () => void
}

/** Waits between reconnect attempts; the last one repeats for as long as the card is open. */
export const REMOTE_PREVIEW_RETRY_MS: readonly number[] = [
  1_000, 2_000, 4_000, 8_000, 15_000, 30_000
]
/** Errors that prove the terminal itself is gone; anything else is only a lost link. */
const TERMINAL_GONE = /terminal_handle_stale|terminal_gone|terminal_not_found/

const RECOVERY_SPREAD_MS = 800
const CONNECT_TIMEOUT_MS = 15_000
const SNAPSHOT_RETRY_ATTEMPTS = 3
const SNAPSHOT_RETRY_DELAY_MS = 150
const FALLBACK_COLS = 80
const FALLBACK_ROWS = 24
const UNAVAILABLE: TerminalPreviewConnectResult = { snapshot: null, replay: [] }
const UNREACHABLE: TerminalPreviewConnectResult = { ...UNAVAILABLE, unreachable: true }

type SnapshotMeta = Parameters<RemoteRuntimeMultiplexedTerminalCallbacks['onSnapshot']>[1]
type OutputMeta = Parameters<RemoteRuntimeMultiplexedTerminalCallbacks['onData']>[1]
type HeldChunk = { data: string; meta: OutputMeta; release: () => void }

type PreviewSession = {
  stream: RemoteRuntimeMultiplexedTerminal | null
  /** The pending first connect; a refresh issued before it lands shares it. */
  opening: Promise<TerminalPreviewConnectResult> | null
  /** The host ended the stream; the pane is gone or unreachable, never "exited" by guess. */
  ended: boolean
  closed: boolean
  /** Live chunks held while a snapshot is in flight, so the boundary can drop covered bytes. */
  gate: HeldChunk[] | null
  /** Output high-water of the applied snapshot; a tagged request still forwards covered chunks. */
  snapshotSeq: number | undefined
  /** Transport credit per emitted chunk, returned in order as the preview parses them. */
  credits: (() => void)[]
  grid: { cols: number; rows: number } | null
  input: RemotePreviewInput
  phoneTyping: boolean
  /** History rows the card asked for, reused by every reopened stream. */
  scrollbackRows: number | undefined
  /** End of the newest output seen; tells whether the screen moved while out of contact. */
  outputSeq: number | undefined
  /** A reopened stream's first screen, kept until the card repaints from it or newer output arrives. */
  reopened: TerminalPreviewConnectResult | null
  /** Tells callbacks of a replaced stream apart from the current one's. */
  generation: number
  /** Failed attempts since the link was last up. */
  failures: number
  retryTimer: ReturnType<typeof setTimeout> | null
  offTriggers: (() => void) | null
}

function snapshotResult(
  session: PreviewSession,
  data: string,
  meta: SnapshotMeta,
  replay: TerminalPreviewReplayChunk[]
): TerminalPreviewConnectResult {
  session.grid =
    typeof meta?.cols === 'number' && typeof meta.rows === 'number'
      ? { cols: meta.cols, rows: meta.rows }
      : null
  return {
    snapshot: {
      data,
      // Why: hosts that omit dims serialized at the PTY grid; the box fit and claim correct it.
      cols: meta?.cols ?? FALLBACK_COLS,
      rows: meta?.rows ?? FALLBACK_ROWS,
      seq: meta?.seq,
      pendingEscapeTailAnsi: meta?.pendingEscapeTailAnsi,
      kittyKeyboardFlags: meta?.kittyKeyboardFlags
    },
    replay
  }
}

/** The part of a chunk the snapshot at `snapshotSeq` does not already contain. */
function outputAfterSnapshot(
  data: string,
  meta: OutputMeta,
  snapshotSeq: number | undefined
): string | null {
  const seq = meta?.seq
  const rawLength = meta?.rawLength ?? (meta?.transformed ? undefined : data.length)
  if (snapshotSeq === undefined || seq === undefined || rawLength === undefined) {
    return data
  }
  if (seq <= snapshotSeq) {
    return null
  }
  const start = seq - rawLength
  if (start >= snapshotSeq) {
    return data
  }
  // A transformed span cannot be split by offset; the host drops it on the same boundary.
  return meta?.transformed ? null : data.slice(snapshotSeq - start)
}

// Why: chunks flushed before a requested snapshot carry no proof of order without a seq.
function releaseGate(session: PreviewSession, snapshotSeq: number | undefined) {
  const held = session.gate ?? []
  session.gate = null
  session.snapshotSeq = snapshotSeq
  const replay: TerminalPreviewReplayChunk[] = []
  for (const chunk of held) {
    const data =
      chunk.meta?.seq === undefined
        ? null
        : outputAfterSnapshot(chunk.data, chunk.meta, snapshotSeq)
    if (data) {
      replay.push({ data, mode: 'live' })
    }
    chunk.release()
  }
  return replay
}

function releaseCredits(session: PreviewSession): void {
  for (const release of session.credits.splice(0)) {
    release()
  }
  for (const chunk of session.gate?.splice(0) ?? []) {
    chunk.release()
  }
}

/**
 * One card's view of a paired host's terminal, over the pane multiplexer: the host serializes snapshots and holds the
 * live-output boundary. Each card gets its own client, so closing one never cuts another card on the same terminal.
 */
export function createRemoteRuntimeTerminalPreview(): TerminalPreviewClient {
  const sessions = new Map<string, PreviewSession>()
  const listeners = new Set<(payload: TerminalPreviewDataPayload) => void>()
  const connectionListeners = new Set<(connection: TerminalPreviewConnection) => void>()

  const emit = (payload: TerminalPreviewDataPayload): void => {
    for (const listener of listeners) {
      listener(payload)
    }
  }

  const announce = (session: PreviewSession): void => {
    if (session.closed) {
      return
    }
    const connection: TerminalPreviewConnection = {
      state: session.failures > 0 ? 'recovering' : 'live',
      phoneTyping: session.phoneTyping,
      ...session.input.state()
    }
    for (const listener of connectionListeners) {
      listener(connection)
    }
  }

  const stopRetrying = (session: PreviewSession): void => {
    if (session.retryTimer) {
      clearTimeout(session.retryTimer)
      session.retryTimer = null
    }
    session.offTriggers?.()
    session.offTriggers = null
  }

  const closeSession = (ptyId: string, session: PreviewSession): void => {
    session.closed = true
    session.generation += 1
    stopRetrying(session)
    releaseCredits(session)
    reportUnsentInput(session.input.dispose())
    session.stream?.close()
    session.stream = null
    if (sessions.get(ptyId) === session) {
      sessions.delete(ptyId)
    }
  }

  const createSession = (handle: string): PreviewSession => {
    const session: PreviewSession = {
      stream: null,
      opening: null,
      ended: false,
      closed: false,
      gate: [],
      snapshotSeq: undefined,
      credits: [],
      grid: null,
      phoneTyping: false,
      scrollbackRows: undefined,
      outputSeq: undefined,
      reopened: null,
      input: createRemotePreviewInput({ handle, onChange: () => announce(session) }),
      generation: 0,
      failures: 0,
      retryTimer: null,
      offTriggers: null
    }
    return session
  }

  /** Keeps trying on a growing delay, and at once when the network, the Mac or the host's link comes back. */
  const scheduleRetry = (
    ptyId: string,
    environmentId: string,
    handle: string,
    session: PreviewSession
  ): void => {
    if (session.closed || session.ended) {
      return
    }
    const retry = (): void => {
      if (session.closed || session.opening || session.stream) {
        return
      }
      if (session.retryTimer) {
        clearTimeout(session.retryTimer)
        session.retryTimer = null
      }
      void openStream(ptyId, environmentId, handle, session).then((result) => {
        if (result.snapshot && !session.closed) {
          session.reopened = result
          emit({ type: 'resync', ptyId })
        }
      })
    }
    if (session.retryTimer) {
      clearTimeout(session.retryTimer)
    }
    const wait =
      REMOTE_PREVIEW_RETRY_MS[
        Math.min(Math.max(session.failures, 1), REMOTE_PREVIEW_RETRY_MS.length) - 1
      ]
    session.retryTimer = setTimeout(retry, wait)
    // Spread out: every card hears the same wake-up, and one link carries all their first screens.
    session.offTriggers ??= onRemotePreviewRecoveryTrigger(environmentId, () => {
      if (session.retryTimer) {
        clearTimeout(session.retryTimer)
      }
      session.retryTimer = setTimeout(retry, Math.random() * RECOVERY_SPREAD_MS)
    })
  }

  function openStream(
    ptyId: string,
    environmentId: string,
    handle: string,
    session: PreviewSession
  ): Promise<TerminalPreviewConnectResult> {
    session.generation += 1
    const generation = session.generation
    const current = (): boolean => !session.closed && session.generation === generation
    session.gate = []
    session.snapshotSeq = undefined
    session.reopened = null
    let opened: RemoteRuntimeMultiplexedTerminal | null = null
    let firstScreen: { data: string; meta: SnapshotMeta } | null = null
    let initialized = false
    const opening = new Promise<TerminalPreviewConnectResult>((resolve) => {
      let settled = false
      const finish = (result: TerminalPreviewConnectResult): void => {
        if (!settled) {
          settled = true
          clearTimeout(timer)
          if (session.generation === generation) {
            session.opening = null
          }
          resolve(result)
        }
      }
      /** Loss of contact is not pane death: keep the card and its typing, and try again. */
      const lose = (): void => {
        if (!current()) {
          finish(UNREACHABLE)
          return
        }
        session.generation += 1
        session.opening = null
        session.stream = null
        session.failures += 1
        // Unknown until the host says so again; typing meanwhile is kept, not refused.
        session.phoneTyping = false
        releaseCredits(session)
        opened?.close()
        session.input.detach()
        finish(UNREACHABLE)
        scheduleRetry(ptyId, environmentId, handle, session)
      }
      const markEnded = (): void => {
        if (!current()) {
          finish(UNAVAILABLE)
          return
        }
        session.ended = true
        stopRetrying(session)
        session.input.detach()
        finish(UNAVAILABLE)
        emit({ type: 'resync', ptyId })
      }
      const timer = setTimeout(lose, CONNECT_TIMEOUT_MS)
      /** Live once both the stream object and its first screen are here; either can come first. */
      const goLive = (): void => {
        if (!opened || !firstScreen || initialized || !current()) {
          return
        }
        initialized = true
        session.stream = opened
        session.failures = 0
        stopRetrying(session)
        const { data, meta } = firstScreen
        const result = snapshotResult(session, data, meta, releaseGate(session, meta?.seq))
        const screenMoved = meta?.seq === undefined || meta.seq !== session.outputSeq
        session.outputSeq = meta?.seq
        session.input.attach(opened, { screenMoved })
        finish(result)
      }
      void getRemoteRuntimeTerminalMultiplexer(environmentId)
        .subscribeTerminal({
          terminal: handle,
          // Why a preview-only id: its viewport claim must release with this stream, not a pane's.
          client: { id: `dashboard-preview:${createBrowserUuid()}`, type: 'desktop' },
          inputSessionId: session.input.sessionId,
          // The card's xterm drops query replies, so a hidden pane's queries must stay with the host.
          passiveView: true,
          scrollbackRows: session.scrollbackRows,
          callbacks: {
            onSnapshot: (data, meta) => {
              if (!current()) {
                return
              }
              if (initialized) {
                // A host-pushed recovery image follows dropped output; repaint through a fresh request.
                emit({ type: 'resync', ptyId })
                return
              }
              firstScreen = { data, meta }
              goLive()
            },
            onData: (data, meta) => {
              if (!current()) {
                return
              }
              const noCredit = (): void => {}
              session.outputSeq = meta?.seq ?? session.outputSeq
              session.reopened = null
              if (session.gate) {
                session.gate.push({
                  data,
                  meta,
                  release: takeCurrentTerminalDeliveryCredit() ?? noCredit
                })
                return
              }
              const uncovered = outputAfterSnapshot(data, meta, session.snapshotSeq)
              if (uncovered) {
                // Why: hold the host's credit until the preview parses the chunk, like a pane does.
                session.credits.push(takeCurrentTerminalDeliveryCredit() ?? noCredit)
                emit({ type: 'data', ptyId, data: uncovered, bytes: uncovered.length })
              }
            },
            onFitOverrideChanged: (event) => {
              if (
                current() &&
                (event.cols !== session.grid?.cols || event.rows !== session.grid?.rows)
              ) {
                session.reopened = null
                emit({ type: 'resync', ptyId })
              }
            },
            onDriverChanged: (driver) => {
              const phoneTyping = driver.kind === 'mobile'
              if (current() && phoneTyping !== session.phoneTyping) {
                session.phoneTyping = phoneTyping
                announce(session)
              }
            },
            onInputAck: (appliedSeq, kind) => {
              if (current()) {
                session.input.acknowledge(appliedSeq, kind)
              }
            },
            onEnd: (verdict) => (verdict === 'exited' ? markEnded() : lose()),
            onError: (message) => (TERMINAL_GONE.test(message) ? markEnded() : lose()),
            onTransportClose: lose
          }
        })
        .then((stream) => {
          if (!current()) {
            stream.close()
            return
          }
          opened = stream
          goLive()
        }, lose)
    })
    if (session.generation === generation) {
      session.opening = opening
    }
    return opening
  }

  async function refreshSession(
    ptyId: string,
    session: PreviewSession,
    scrollbackRows: number | undefined
  ): Promise<TerminalPreviewConnectResult> {
    const stream = session.stream
    if (!stream) {
      return UNREACHABLE
    }
    session.gate = []
    for (let attempt = 0; attempt < SNAPSHOT_RETRY_ATTEMPTS; attempt++) {
      const outcome = await stream.serializeBufferOutcome({ scrollbackRows }).catch(() => null)
      if (session.closed) {
        return UNAVAILABLE
      }
      if (session.stream !== stream) {
        // The transport dropped mid-request; reopen rather than report the pane gone.
        return client.connect(ptyId, { scrollbackRows })
      }
      const snapshot = outcome?.snapshot
      if (snapshot) {
        session.outputSeq = snapshot.seq ?? session.outputSeq
        return snapshotResult(session, snapshot.data, snapshot, releaseGate(session, snapshot.seq))
      }
      if (outcome?.availability.kind !== 'retry-worthy') {
        break
      }
      await new Promise((resolve) => setTimeout(resolve, SNAPSHOT_RETRY_DELAY_MS))
    }
    for (const chunk of session.gate?.splice(0) ?? []) {
      chunk.release()
    }
    session.gate = null
    return UNAVAILABLE
  }

  const client: TerminalPreviewClient = {
    connect: (ptyId, opts) => {
      const parts = parseRemoteRuntimePtyId(ptyId)
      // Why: an id without its owner cannot be routed; guessing the active server could show another host's pane.
      if (!parts?.environmentId) {
        return Promise.resolve(UNAVAILABLE)
      }
      const existing = sessions.get(ptyId)
      if (existing?.ended) {
        closeSession(ptyId, existing)
        return Promise.resolve(UNAVAILABLE)
      }
      if (existing?.opening) {
        return existing.opening
      }
      if (existing?.reopened) {
        const result = existing.reopened
        existing.reopened = null
        return Promise.resolve(result)
      }
      if (existing?.stream) {
        return refreshSession(ptyId, existing, opts?.scrollbackRows)
      }
      const session = existing ?? createSession(parts.handle)
      session.scrollbackRows = opts?.scrollbackRows
      sessions.set(ptyId, session)
      return openStream(ptyId, parts.environmentId, parts.handle, session)
    },
    input: (ptyId, data) => {
      const session = sessions.get(ptyId)
      // While a phone types the host drops this but still acknowledges it; the card says why nothing appears.
      return Promise.resolve(!!session && !session.phoneTyping && session.input.send(data))
    },
    fit: (ptyId, cols, rows) => {
      const session = sessions.get(ptyId)
      if (!session) {
        return Promise.resolve(null)
      }
      // Why: the host answers the claim with a fit-override event, which triggers the resync repaint.
      const claimed = session.stream?.claimViewport(cols, rows) ?? false
      return Promise.resolve(claimed ? { cols, rows } : null)
    },
    // Why in order: the preview acknowledges chunks as xterm parses them, which is emit order.
    ack: (ptyId) => {
      sessions.get(ptyId)?.credits.shift()?.()
      return Promise.resolve()
    },
    unsubscribe: (ptyId) => {
      const session = sessions.get(ptyId)
      if (session) {
        closeSession(ptyId, session)
      }
      return Promise.resolve()
    },
    onData: (callback) => {
      listeners.add(callback)
      return () => listeners.delete(callback)
    },
    onConnection: (callback) => {
      connectionListeners.add(callback)
      return () => connectionListeners.delete(callback)
    },
    resolveHeldInput: (decision) => {
      for (const session of sessions.values()) {
        session.input.resolveHeld(decision)
      }
    },
    dismissUnconfirmedInput: () => {
      for (const session of sessions.values()) {
        session.input.dismissUnconfirmed()
      }
    }
  }
  return client
}
