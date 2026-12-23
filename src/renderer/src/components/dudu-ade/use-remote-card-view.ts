import { useEffect, useState } from 'react'

/** Long enough that panning back and forth does not fetch the same screen again and again. */
export const REMOTE_CARD_LINGER_MS = 30_000
/** A card that was typed in stays far longer: closing its view would cut off input still waiting for the link. */
export const REMOTE_USED_CARD_LINGER_MS = 10 * 60_000
/** History a paired Mac's card starts with; the whole setting would travel over the network for every card. */
export const REMOTE_CARD_HISTORY_ROWS = 200

/** Whether a paired Mac's card streams; off screen it stops after a while. */
export function useRemoteCardStreams(remote: boolean, visible: boolean, focused: boolean): boolean {
  const [streams, setStreams] = useState(visible || focused)
  const [used, setUsed] = useState(focused)
  if (focused && !used) {
    setUsed(true)
  }
  const wanted = visible || focused
  if (wanted && !streams) {
    setStreams(true)
  }
  useEffect(() => {
    if (!remote || wanted) {
      return
    }
    const timer = setTimeout(
      () => setStreams(false),
      used ? REMOTE_USED_CARD_LINGER_MS : REMOTE_CARD_LINGER_MS
    )
    return () => clearTimeout(timer)
  }, [remote, wanted, used])
  return !remote || streams
}
