import { toast } from 'sonner'
import { DUDU_ADE_COPY } from '../dudu-ade/dudu-ade-copy'

/** A view can close with typing still waiting (its Mac restarted, the card was resized); it is never dropped silently. */
export function reportUnsentInput(left: { heldText: string; unconfirmedChars: number }): void {
  if (left.heldText) {
    toast(DUDU_ADE_COPY.remoteLeftover(left.heldText.length), {
      duration: Infinity,
      action: {
        label: DUDU_ADE_COPY.remoteLeftoverCopy,
        onClick: () => void window.api.ui.writeClipboardText(left.heldText)
      }
    })
  }
  if (left.unconfirmedChars > 0) {
    toast(DUDU_ADE_COPY.remoteUnconfirmed(left.unconfirmedChars), { duration: Infinity })
  }
}
