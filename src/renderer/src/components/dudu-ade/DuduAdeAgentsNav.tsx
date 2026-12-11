import { useState } from 'react'
import { BarChart3, Bot, ChevronDown, ChevronRight, FileText, Plus, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'
import { AGENTS_COPY } from './agents-copy'
import { openAccountSettings } from './AgentsPanel'
import { useDuduAdeStore, type AgentsTab } from './dudu-ade-store'

const TABS: { id: AgentsTab; label: string; icon: typeof Bot }[] = [
  { id: 'dashboard', label: AGENTS_COPY.dashboard, icon: BarChart3 },
  { id: 'instructions', label: AGENTS_COPY.instructions, icon: FileText },
  { id: 'skills', label: AGENTS_COPY.skills, icon: Sparkles }
]

const ROW =
  'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] font-medium tracking-tight transition-colors'

/** Top sidebar group: agent dashboard, instructions, skills and a shortcut to connect a new account. */
export function DuduAdeAgentsNav(): React.JSX.Element {
  const [open, setOpen] = useState(true)
  const panel = useDuduAdeStore((s) => s.panel)
  const tab = useDuduAdeStore((s) => s.agentsTab)
  const openAgents = useDuduAdeStore((s) => s.openAgents)
  const closePanel = useDuduAdeStore((s) => s.closePanel)
  const Chevron = open ? ChevronDown : ChevronRight
  return (
    <div className="flex flex-col">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className={cn(
          ROW,
          'text-worktree-sidebar-foreground/60 hover:bg-worktree-sidebar-foreground/8'
        )}
      >
        <Bot className="size-4 shrink-0 text-worktree-sidebar-foreground/30" strokeWidth={1.75} />
        <span className="flex-1">{AGENTS_COPY.group}</span>
        <Chevron className="size-3.5 text-worktree-sidebar-foreground/40" />
      </button>
      {open ? (
        <div className="flex flex-col pl-4">
          {TABS.map(({ id, label, icon: Icon }) => {
            const active = panel === 'agents' && tab === id
            return (
              <button
                key={id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => (active ? closePanel() : openAgents(id))}
                className={cn(
                  ROW,
                  active
                    ? 'bg-worktree-sidebar-accent text-worktree-sidebar-accent-foreground'
                    : 'text-worktree-sidebar-foreground/60 hover:bg-worktree-sidebar-foreground/8'
                )}
              >
                <Icon
                  className={cn(
                    'size-4 shrink-0',
                    !active && 'text-worktree-sidebar-foreground/30'
                  )}
                  strokeWidth={active ? 2.25 : 1.75}
                />
                <span className="flex-1">{label}</span>
              </button>
            )
          })}
          <button
            type="button"
            onClick={openAccountSettings}
            title={AGENTS_COPY.connectHint}
            className={cn(
              ROW,
              'text-worktree-sidebar-foreground/60 hover:bg-worktree-sidebar-foreground/8'
            )}
          >
            <Plus
              className="size-4 shrink-0 text-worktree-sidebar-foreground/30"
              strokeWidth={1.75}
            />
            <span className="flex-1">{AGENTS_COPY.connect}</span>
          </button>
        </div>
      ) : null}
    </div>
  )
}
