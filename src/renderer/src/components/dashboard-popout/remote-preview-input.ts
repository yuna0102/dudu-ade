import {
  createRemoteRuntimeInputJournal,
  type RemoteRuntimeInputStream
} from '@/components/terminal-pane/remote-runtime-input-journal'
import type { TerminalInputAckKind } from '../../../../shared/terminal-stream-protocol'

/** Input typed longer ago than this is never replayed on its own: the screen it answered may be gone. */
export const REMOTE_PREVIEW_INPUT_FRESH_MS = 30_000
/** An unconfirmed Enter older than this is not replayed onto a screen that has moved on. */
export const REMOTE_PREVIEW_ENTER_FRESH_MS = 5_000
/** Bounds what one card holds while its host is out of reach. */
export const REMOTE_PREVIEW_HELD_INPUT_MAX = 64 * 1024

/** Enter, interrupt, end of input and escapes act on whatever the screen now asks. */
// eslint-disable-next-line no-control-regex -- Why: these are the control bytes being looked for.
const ACTS_ON_SCREEN = /[\r\n\x03\x04\x1b]/
/** A whole bracketed paste, or text up to the next Enter. */
// eslint-disable-next-line no-control-regex -- Why: terminals mark a paste with escape sequences.
const BEFORE_ENTER = /^(?:\x1b\[200~[\s\S]*?\x1b\[201~|[^\r])+/
/** Agent CLIs take text and Enter arriving together as a paste and do not submit it. */
export const REMOTE_PREVIEW_ENTER_PAUSE_MS = 300

export type RemotePreviewInputStream = RemoteRuntimeInputStream & {
  acknowledgesInput: () => boolean
}

export type RemotePreviewInputState = {
  /** Characters typed while out of contact and not sent yet. */
  heldChars: number
  /** The held input is too old, or its terminal host restarted, so the user decides. */
  needsDecision: boolean
  /** Characters sent before an outage whose delivery cannot be proven; never sent again. */
  unconfirmedChars: number
}

export type RemotePreviewInput = {
  readonly sessionId: string
  send: (text: string) => boolean
  /** A stream that has shown its first screen; replays what is still safe to replay. */
  attach: (stream: RemotePreviewInputStream, opts?: { screenMoved?: boolean }) => void
  detach: () => void
  acknowledge: (appliedSeq: number, kind: TerminalInputAckKind) => void
  resolveHeld: (decision: 'send' | 'discard') => void
  dismissUnconfirmed: () => void
  state: () => RemotePreviewInputState
  /** Ends it and hands back what never went out, and how much was sent without proof of arrival. */
  dispose: () => { heldText: string; unconfirmedChars: number }
}

/**
 * Keeps a board card's typing across an outage. Sent input is sequenced, so a reconnect replays it without running
 * it twice; input typed while disconnected waits and goes out in order, unless it has gone stale.
 */
export function createRemotePreviewInput(args: {
  handle: string
  onChange: () => void
  now?: () => number
}): RemotePreviewInput {
  const now = args.now ?? ((): number => Date.now())
  const endpoint = { handle: args.handle, incarnationId: null }
  let stream: RemotePreviewInputStream | null = null
  let ledgerId: string | null = null
  let attachedBefore = false
  let held = ''
  let heldSince = 0
  let needsDecision = false
  let unconfirmedChars = 0
  let enterTimer: ReturnType<typeof setTimeout> | null = null
  let inFlight: { seq: number; at: number; chars: number; acts: boolean }[] = []
  const journal = createRemoteRuntimeInputJournal({
    currentStream: () => (stream ? { stream, endpoint } : null)
  })

  const transmit = (text: string): boolean => {
    if (!stream) {
      return false
    }
    if (!stream.acknowledgesInput()) {
      return stream.sendInput(text)
    }
    const at = now()
    for (const seq of journal.send(stream, endpoint, [{ text, queryReply: false }])) {
      inFlight.push({ seq, at, chars: text.length, acts: ACTS_ON_SCREEN.test(text) })
    }
    return true
  }

  const hold = (text: string): boolean => {
    if (held.length + text.length > REMOTE_PREVIEW_HELD_INPUT_MAX) {
      return false
    }
    if (!held) {
      heldSince = now()
    }
    held += text
    args.onChange()
    return true
  }

  const stopFlushing = (): void => {
    if (enterTimer) {
      clearTimeout(enterTimer)
      enterTimer = null
    }
  }

  /** Text and Enter go out one after the other; keys typed meanwhile join the rest of the held input. */
  const flushHeld = (): void => {
    stopFlushing()
    needsDecision = false
    if (!held) {
      return
    }
    const part = BEFORE_ENTER.exec(held)?.[0] ?? '\r'
    if (!transmit(part)) {
      needsDecision = true
      return
    }
    held = held.slice(part.length)
    if (held) {
      scheduleFlush()
    }
  }
  function scheduleFlush(): void {
    stopFlushing()
    enterTimer = setTimeout(() => {
      enterTimer = null
      flushHeld()
      args.onChange()
    }, REMOTE_PREVIEW_ENTER_PAUSE_MS)
  }

  return {
    sessionId: journal.sessionId,
    send(text) {
      // Held input goes first, so later keys join it rather than overtake it.
      return !stream || held || needsDecision ? hold(text) : transmit(text)
    },
    attach(next, opts) {
      const nextLedger = next.acknowledgesInput() ? next.inputLedgerId() : null
      const sameLedger = nextLedger !== null && nextLedger === ledgerId
      const firstAttach = !attachedBefore
      const stale = (at: number): boolean => now() - at > REMOTE_PREVIEW_INPUT_FRESH_MS
      stream = next
      ledgerId = nextLedger
      attachedBefore = true
      const resent = inFlight.length > 0
      if (inFlight.length > 0) {
        const answersOldScreen =
          opts?.screenMoved === true &&
          inFlight.some((entry) => entry.acts && now() - entry.at > REMOTE_PREVIEW_ENTER_FRESH_MS)
        if (sameLedger && !answersOldScreen && !stale(inFlight[0].at)) {
          journal.resume(next, endpoint)
        } else {
          unconfirmedChars += inFlight.reduce((sum, entry) => sum + entry.chars, 0)
          inFlight = []
          journal.discard()
        }
      }
      if (held) {
        const safe = firstAttach || !opts?.screenMoved || !ACTS_ON_SCREEN.test(held)
        // A decision already asked for stays the user's, even if the rest now looks harmless.
        if (!needsDecision && (sameLedger || firstAttach) && safe && !stale(heldSince)) {
          if (resent && held.startsWith('\r')) {
            scheduleFlush()
          } else {
            flushHeld()
          }
        } else {
          needsDecision = true
        }
      }
      args.onChange()
    },
    detach() {
      if (enterTimer) {
        // Part of it already ran; the rest may answer a different screen after the outage.
        needsDecision = true
      }
      stopFlushing()
      stream = null
      args.onChange()
    },
    acknowledge(appliedSeq, kind) {
      journal.acknowledge(appliedSeq, kind)
      const settled = inFlight.filter((entry) => entry.seq <= appliedSeq)
      inFlight = inFlight.filter((entry) => entry.seq > appliedSeq)
      const unknown =
        kind === 'delivery-unknown' ? settled.find((entry) => entry.seq === appliedSeq) : undefined
      if (unknown) {
        unconfirmedChars += unknown.chars
        args.onChange()
      }
    },
    resolveHeld(decision) {
      if (decision === 'discard') {
        held = ''
        needsDecision = false
      } else if (stream) {
        flushHeld()
      }
      args.onChange()
    },
    dismissUnconfirmed() {
      unconfirmedChars = 0
      args.onChange()
    },
    state: () => ({ heldChars: held.length, needsDecision, unconfirmedChars }),
    dispose() {
      const left = {
        heldText: held,
        // With the link up, an acknowledgement is only moments away and says nothing is wrong.
        unconfirmedChars:
          unconfirmedChars + (stream ? 0 : inFlight.reduce((sum, entry) => sum + entry.chars, 0))
      }
      stopFlushing()
      stream = null
      held = ''
      inFlight = []
      journal.discard()
      return left
    }
  }
}
