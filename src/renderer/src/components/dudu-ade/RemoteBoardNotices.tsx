import { useEffect } from 'react'
import { WifiOff } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useBoardHostName } from './BoardHostPicker'
import { DUDU_ADE_COPY } from './dudu-ade-copy'
import { useDuduAdeStore } from './dudu-ade-store'

/**
 * On a paired Mac's board: says when that Mac stops answering, and answers every way into a handoff or a relay.
 * Both open windows and read files on this Mac, so they would not reach the terminals shown here.
 */
export function RemoteBoardNotices({
  unreachable
}: {
  unreachable: boolean
}): React.JSX.Element | null {
  const name = useBoardHostName()
  const setBoardHost = useDuduAdeStore((s) => s.setBoardHost)
  const asked = useDuduAdeStore((s) => s.handoffFrom !== null || s.relayFrom !== null)
  useEffect(() => {
    if (asked) {
      toast(DUDU_ADE_COPY.hostLocalOnly)
      const store = useDuduAdeStore.getState()
      store.setHandoffFrom(null)
      store.setRelayFrom(null)
    }
  }, [asked])
  if (!unreachable) {
    return null
  }
  return (
    <div
      role="status"
      data-board-ui
      className="absolute inset-x-0 top-14 z-20 mx-auto flex w-fit max-w-[90%] items-center gap-2 rounded-md border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-xs"
    >
      <WifiOff className="size-3.5 shrink-0 text-muted-foreground" />
      <span>{DUDU_ADE_COPY.hostUnreachable(name)}</span>
      <Button size="xs" variant="ghost" onClick={() => setBoardHost(null)}>
        {DUDU_ADE_COPY.hostShowThisMac}
      </Button>
    </div>
  )
}
