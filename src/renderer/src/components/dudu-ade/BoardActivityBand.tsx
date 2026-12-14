import { memo } from 'react'
import { FileCode2, FolderGit2, GitBranch, Workflow } from 'lucide-react'
import type { AgentActivity } from '../../../../shared/dudu-ade-code-board'
import { useDuduAdeStore } from './dudu-ade-store'
import { useNow } from './use-now'

/** Recent work of one window: its own latest group, and how many of its sub-agents are busy. */
export function windowActivity(
  activity: readonly AgentActivity[],
  paneKey: string,
  now: number,
  busyMs = 10 * 60 * 1000
): { main: AgentActivity | null; busySubagents: number } {
  const mine = activity.filter((entry) => entry.paneKey === paneKey)
  const main = mine.find((entry) => !entry.subagent) ?? mine[0] ?? null
  const busy = new Set(
    mine.filter((entry) => entry.subagent && now - entry.lastAt < busyMs).map((e) => e.subagent!.id)
  )
  return { main, busySubagents: busy.size }
}

/** One line under a terminal card's header: repository, branch, the file touched last, busy sub-agents. */
export const BoardActivityBand = memo(function BoardActivityBand({
  paneKey
}: {
  paneKey: string
}): React.JSX.Element | null {
  const activity = useDuduAdeStore((s) => s.agentActivity)
  const now = useNow(30_000)
  const { main, busySubagents } = windowActivity(activity, paneKey, now)
  if (!main) {
    return null
  }
  const file = main.files[0]?.path.split('/').pop()
  return (
    <div
      className="flex h-6 shrink-0 items-center gap-3 overflow-hidden border-b border-border bg-muted/30 px-2.5 text-2xs whitespace-nowrap text-muted-foreground"
      title={main.files.map((f) => f.path).join('\n')}
    >
      <span className="flex items-center gap-1">
        <FolderGit2 className="size-3" />
        {main.repoName}
      </span>
      <span className="flex min-w-0 items-center gap-1 font-mono">
        <GitBranch className="size-3 shrink-0" />
        <span className="truncate">{main.branch}</span>
      </span>
      {file ? (
        <span className="flex min-w-0 items-center gap-1 font-mono text-foreground/80">
          <FileCode2 className="size-3 shrink-0" />
          <span className="truncate">{file}</span>
        </span>
      ) : null}
      {busySubagents > 0 ? (
        <span className="flex items-center gap-1">
          <Workflow className="size-3" />
          {`하위 ${busySubagents}`}
        </span>
      ) : null}
    </div>
  )
})
