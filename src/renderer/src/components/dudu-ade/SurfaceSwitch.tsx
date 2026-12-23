import { AudioLines, Brain, SquareTerminal } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useDuduAdeStore } from './dudu-ade-store'

const SURFACES = [
  { panel: 'board', label: 'Terminal', icon: SquareTerminal },
  { panel: 'assets', label: 'Brain', icon: Brain },
  { panel: 'voice', label: 'Voice', icon: AudioLines }
] as const

/** The app's three screens: windows at work, what they made, and talking to them. */
export function SurfaceSwitch({ compact = false }: { compact?: boolean }): React.JSX.Element {
  // Every other page (workspace, settings, agents) belongs to Terminal.
  const shown = useDuduAdeStore((s) =>
    s.panel === 'assets' || s.panel === 'voice' ? s.panel : 'board'
  )
  const openPanel = useDuduAdeStore((s) => s.openPanel)
  return (
    <div
      role="group"
      aria-label="화면 전환"
      className={cn(
        'grid grid-cols-3 gap-1 rounded-lg',
        compact ? 'bg-muted p-0.5' : 'mb-2 bg-worktree-sidebar-foreground/5 p-1'
      )}
    >
      {SURFACES.map(({ panel, label, icon: Icon }) => {
        const active = panel === shown
        return (
          <button
            key={panel}
            type="button"
            aria-pressed={active}
            onClick={() => openPanel(panel)}
            className={cn(
              'flex items-center justify-center rounded-md font-semibold transition-colors',
              compact ? 'gap-1 px-2 py-0.5 text-2xs' : 'flex-col gap-1 py-2.5 text-xs',
              compact
                ? active
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
                : active
                  ? 'bg-worktree-sidebar-accent text-worktree-sidebar-accent-foreground shadow-xs'
                  : 'text-worktree-sidebar-foreground/60 hover:bg-worktree-sidebar-foreground/8'
            )}
          >
            <Icon className={compact ? 'size-3.5' : 'size-5'} />
            {label}
          </button>
        )
      })}
    </div>
  )
}
