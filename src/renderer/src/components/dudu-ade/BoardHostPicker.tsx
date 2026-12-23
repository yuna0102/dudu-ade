import { Check, ChevronDown, Laptop, Monitor, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import {
  runtimeHostConnectionStateForEntry,
  runtimeStatusForOverall,
  type HostStatus
} from '@/runtime/runtime-host-connection-state'
import { useAppStore } from '@/store'
import { afterMenuCloses } from './after-menu'
import { DUDU_ADE_COPY } from './dudu-ade-copy'
import { useDuduAdeStore } from './dudu-ade-store'
import { useMacSetup } from './mac-setup-store'

const STATUS: Record<HostStatus, { label: string; dot: string }> = {
  connected: { label: DUDU_ADE_COPY.hostConnected, dot: 'bg-status-success' },
  connecting: { label: DUDU_ADE_COPY.hostConnecting, dot: 'bg-muted-foreground' },
  disconnected: { label: DUDU_ADE_COPY.hostDisconnected, dot: 'bg-destructive' }
}

function useHostStatus(hostId: string): HostStatus {
  return useAppStore((s) =>
    runtimeStatusForOverall(
      runtimeHostConnectionStateForEntry(s.runtimeStatusByEnvironmentId.get(hostId))
    )
  )
}

function StatusDot({ hostId }: { hostId: string }): React.JSX.Element {
  const { label, dot } = STATUS[useHostStatus(hostId)]
  return (
    <span role="img" aria-label={label} title={label} className={cn('size-2 rounded-full', dot)} />
  )
}

/** The name the user gave the Mac whose terminals the board shows. */
export function useBoardHostName(): string {
  const hostId = useDuduAdeStore((s) => s.boardHostId)
  return useAppStore((s) =>
    hostId
      ? (s.runtimeEnvironments.find((entry) => entry.id === hostId)?.name ?? hostId)
      : DUDU_ADE_COPY.hostThisMac
  )
}

/** Which Mac's terminals the board shows, and the way to pair another. */
export function BoardHostPicker(): React.JSX.Element {
  const hostId = useDuduAdeStore((s) => s.boardHostId)
  const setBoardHost = useDuduAdeStore((s) => s.setBoardHost)
  const environments = useAppStore((s) => s.runtimeEnvironments)
  const name = useBoardHostName()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="xs"
          className="mr-1 shrink-0"
          title={DUDU_ADE_COPY.hostMenu}
        >
          {hostId ? <Monitor /> : <Laptop />}
          <span className="max-w-40 truncate">{name}</span>
          {hostId ? <StatusDot hostId={hostId} /> : null}
          <ChevronDown />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuLabel>{DUDU_ADE_COPY.hostMenu}</DropdownMenuLabel>
        <DropdownMenuItem onSelect={() => setBoardHost(null)}>
          <Laptop />
          <span className="flex-1">{DUDU_ADE_COPY.hostThisMac}</span>
          {hostId === null ? <Check /> : null}
        </DropdownMenuItem>
        {environments.map((environment) => (
          <DropdownMenuItem key={environment.id} onSelect={() => setBoardHost(environment.id)}>
            <Monitor />
            <span className="min-w-0 flex-1 truncate">{environment.name}</span>
            <StatusDot hostId={environment.id} />
            {hostId === environment.id ? <Check /> : null}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => afterMenuCloses(useMacSetup.getState().show)}>
          <Plus />
          {DUDU_ADE_COPY.hostAdd}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
