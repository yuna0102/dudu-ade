import { Loader2, Smartphone, WifiOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DUDU_ADE_COPY } from '../dudu-ade/dudu-ade-copy'
import type { TerminalPreviewConnection } from './remote-runtime-terminal-preview-api'

/** What a remote card's link is doing, and what became of the input typed while it was down. Hidden when all is well. */
export function RemotePreviewStatus({
  connection,
  onResolveHeld,
  onDismissUnconfirmed
}: {
  connection: TerminalPreviewConnection
  onResolveHeld: (decision: 'send' | 'discard') => void
  onDismissUnconfirmed: () => void
}): React.JSX.Element | null {
  const { state, heldChars, needsDecision, unconfirmedChars, phoneTyping } = connection
  const recovering = state === 'recovering'
  if (!recovering && !needsDecision && unconfirmedChars === 0 && !phoneTyping) {
    return null
  }
  if (recovering && heldChars === 0) {
    // A lost Mac takes every card with it; the board says so once, so each card only shows a mark.
    return (
      <span
        role="status"
        aria-label={DUDU_ADE_COPY.remoteRecovering}
        title={DUDU_ADE_COPY.remoteRecovering}
        className="absolute top-2 right-2 z-20 rounded-md border border-border bg-popover p-1.5"
      >
        <Loader2 className="size-3.5 animate-spin text-muted-foreground motion-reduce:animate-none" />
      </span>
    )
  }
  return (
    <div
      role="status"
      // The card locks and focuses on a press; these buttons must not reach the terminal under them.
      onPointerDown={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.stopPropagation()}
      className="pointer-events-auto relative z-20 mb-1.5 flex shrink-0 flex-wrap items-center gap-2 rounded-md border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-xs"
    >
      {recovering ? (
        <>
          <Loader2 className="size-3.5 animate-spin text-muted-foreground motion-reduce:animate-none" />
          <span className="flex-1">{DUDU_ADE_COPY.remoteRecoveringHeld(heldChars)}</span>
        </>
      ) : needsDecision ? (
        <>
          <span className="flex-1">{DUDU_ADE_COPY.remoteHeld(heldChars)}</span>
          <Button size="xs" variant="ghost" onClick={() => onResolveHeld('discard')}>
            {DUDU_ADE_COPY.remoteHeldDiscard}
          </Button>
          <Button size="xs" onClick={() => onResolveHeld('send')}>
            {DUDU_ADE_COPY.remoteHeldSend}
          </Button>
        </>
      ) : unconfirmedChars > 0 ? (
        <>
          <WifiOff className="size-3.5 text-muted-foreground" />
          <span className="flex-1">{DUDU_ADE_COPY.remoteUnconfirmed(unconfirmedChars)}</span>
          <Button size="xs" variant="ghost" onClick={onDismissUnconfirmed}>
            {DUDU_ADE_COPY.remoteUnconfirmedOk}
          </Button>
        </>
      ) : (
        <>
          <Smartphone className="size-3.5 text-muted-foreground" />
          <span className="flex-1">{DUDU_ADE_COPY.remotePhoneTyping}</span>
        </>
      )}
    </div>
  )
}
