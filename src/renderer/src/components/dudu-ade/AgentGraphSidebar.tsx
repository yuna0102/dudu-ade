import { useState } from 'react'
import { ChevronDown, ChevronRight, GitBranch } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { GraphWindow } from './agent-graph-model'
import { useDuduAdeStore } from './dudu-ade-store'
import { useWorktreeChoices } from './worktree-choices'

/**
 * Workspaces and who works in each: a workspace with agents in it lists them (a click picks that agent in the
 * graph); quiet workspaces fold away under one line.
 */
export function AgentGraphSidebar({
  windows,
  selectedKey,
  onSelect
}: {
  windows: GraphWindow[]
  selectedKey: string | null
  onSelect: (nodeId: string, repoPath: string) => void
}): React.JSX.Element {
  const choices = useWorktreeChoices()
  const activity = useDuduAdeStore((s) => s.agentActivity)
  const [showQuiet, setShowQuiet] = useState(false)
  const windowOf = new Map(windows.map((w) => [w.paneKey, w]))
  const rows = choices.map((choice) => {
    const here = activity.filter((a) => a.repo === choice.path && a.branch === choice.branch)
    const agents = here.flatMap((a) => {
      const owner = windowOf.get(a.paneKey)
      if (!owner) {
        return []
      }
      return [
        {
          id: a.subagent ? `${owner.key}#${a.subagent.id}` : owner.key,
          label: a.subagent ? a.subagent.description : owner.label,
          sub: a.subagent !== null,
          file: a.files[0]?.path.split('/').pop() ?? ''
        }
      ]
    })
    return { choice, agents }
  })
  const busy = rows.filter((row) => row.agents.length > 0)
  const quiet = rows.filter((row) => row.agents.length === 0)
  return (
    <aside className="flex w-64 shrink-0 flex-col overflow-auto scrollbar-sleek border-r border-border bg-card text-xs">
      <div className="px-3 pt-3 pb-1.5 text-2xs font-semibold text-muted-foreground">
        워크트리와 담당 에이전트
      </div>
      {busy.length === 0 ? (
        <p className="px-3 pb-2 text-2xs leading-relaxed text-muted-foreground">
          최근 30분 동안 파일을 고친 에이전트가 없습니다
        </p>
      ) : null}
      {busy.map(({ choice, agents }) => (
        <div
          key={choice.id}
          className="mx-2 mb-1.5 rounded-lg border border-border bg-background/60 p-2"
        >
          <div className="flex min-w-0 items-center gap-1.5">
            <GitBranch className="size-3.5 shrink-0 text-primary" />
            <span className="truncate font-mono text-[11px] font-semibold">{choice.branch}</span>
          </div>
          <div className="mb-1 truncate pl-5 text-2xs text-muted-foreground">{choice.repo}</div>
          {agents.map((agent) => (
            <button
              key={agent.id}
              type="button"
              onClick={() => onSelect(agent.id, choice.path)}
              className={cn(
                'flex w-full items-center gap-1.5 rounded-md px-1.5 py-1 text-left hover:bg-muted/60',
                selectedKey === agent.id && 'bg-primary/10'
              )}
            >
              <span
                className={cn(
                  'size-1.5 shrink-0 rounded-full',
                  agent.sub ? 'bg-primary/60' : 'bg-emerald-400'
                )}
              />
              <span className="min-w-0 flex-1 truncate">{agent.label}</span>
              <span className="max-w-20 shrink-0 truncate font-mono text-[10px] text-muted-foreground">
                {agent.file}
              </span>
            </button>
          ))}
        </div>
      ))}
      {quiet.length > 0 ? (
        <button
          type="button"
          onClick={() => setShowQuiet((v) => !v)}
          className="mx-2 mt-1 flex items-center gap-1 rounded-md px-1.5 py-1 text-2xs text-muted-foreground hover:bg-muted/50"
        >
          {showQuiet ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
          {`작업 없는 워크트리 ${quiet.length}개`}
        </button>
      ) : null}
      {showQuiet
        ? quiet.map(({ choice }) => (
            <div
              key={choice.id}
              className="mx-2 truncate px-1.5 py-0.5 text-2xs text-muted-foreground"
            >
              {choice.label}
            </div>
          ))
        : null}
    </aside>
  )
}
