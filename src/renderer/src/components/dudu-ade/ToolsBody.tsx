import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { useAppStore } from '@/store'
import { paneKeyOf } from './board-agent-labels'
import { useBoardLive } from './board-live'
import { cardDisplayTitle } from './BoardTerminalCard'
import { useDuduAdeStore } from './dudu-ade-store'
import { agoText, TOOL_LIVE_MS, TOOL_META, TOOL_ORDER } from './outside-tools'
import { usePrState, useToolUses } from './use-outside-tools'
import { useWorktreeChoices, WorktreeOptions } from './worktree-choices'

const PR_TONE = {
  run: 'text-amber-300',
  ok: 'text-emerald-300',
  bad: 'text-red-300',
  idle: 'text-muted-foreground'
}

/** Card: what the board's windows did in GitHub, Figma, Chrome and Linear lately, and the branch's PR state. */
export function ToolsBody({
  repoPath,
  onRepo
}: {
  repoPath: string | undefined
  onRepo: (repoPath: string) => void
}): React.JSX.Element {
  const repos = useWorktreeChoices()
  const activeWorktreeId = useAppStore((s) => s.activeWorktreeId)
  const path =
    repoPath ?? repos.find((repo) => repo.id === activeWorktreeId)?.path ?? repos[0]?.path
  const pr = usePrState(path)
  const uses = useToolUses()
  const { terminals } = useBoardLive()
  const names = useDuduAdeStore((s) => s.board.names)
  const focusCard = useDuduAdeStore((s) => s.focusCard)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10_000)
    return () => clearInterval(timer)
  }, [])
  const byPane = new Map(terminals.map((t) => [paneKeyOf(t), t]))
  const mine = uses.filter((use) => byPane.has(use.paneKey))

  return (
    <div className="flex h-full min-h-0 flex-col text-xs">
      <div className="flex shrink-0 items-center gap-1.5 border-b border-border px-2 py-1">
        <select
          className="h-6 min-w-0 flex-1 rounded border border-border bg-background px-1 text-xs"
          value={path ?? ''}
          onChange={(event) => onRepo(event.target.value)}
          aria-label="저장소"
        >
          <WorktreeOptions choices={repos} value={(choice) => choice.path} />
        </select>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-auto scrollbar-sleek p-2">
        {TOOL_ORDER.map((tool) => {
          const meta = TOOL_META[tool]
          const Icon = meta.icon
          const recent = mine.filter((use) => use.tool === tool).toSorted((a, b) => b.at - a.at)
          const live = recent[0] && now - recent[0].at < TOOL_LIVE_MS
          return (
            <div
              key={tool}
              className={cn(
                'rounded-lg border-2 p-2',
                recent.length > 0 || tool === 'github' ? meta.tone : 'border-border opacity-60'
              )}
            >
              <div className="flex items-center gap-1.5">
                <Icon className="size-4" />
                <span className="font-semibold text-foreground">{meta.label}</span>
                {live && (
                  <span className="rounded-full bg-primary/20 px-1.5 text-2xs text-primary">
                    사용 중
                  </span>
                )}
                {tool === 'github' && (
                  <span className={cn('ml-auto text-2xs font-medium', PR_TONE[pr.tone])}>
                    {pr.branch ? `${pr.label}` : pr.label}
                  </span>
                )}
              </div>
              {tool === 'github' && pr.branch && (
                <div className="mt-0.5 text-2xs text-muted-foreground">{pr.branch}</div>
              )}
              {recent.length === 0 ? (
                <div className="mt-1 text-2xs text-muted-foreground">최근 30분 사용 기록 없음</div>
              ) : (
                <ul className="mt-1 flex flex-col gap-0.5">
                  {recent.slice(0, 3).map((use) => {
                    const terminal = byPane.get(use.paneKey)
                    return (
                      <li key={`${use.paneKey}-${use.at}-${use.detail}`}>
                        <button
                          type="button"
                          onClick={() => terminal && focusCard(terminal.key)}
                          className="flex w-full gap-1.5 text-left text-2xs hover:underline"
                          title="눌러서 이 창으로 이동"
                        >
                          <span className="shrink-0 font-medium text-foreground">
                            {terminal ? cardDisplayTitle(terminal, names) : '창'}
                          </span>
                          <span className="min-w-0 flex-1 truncate font-mono text-muted-foreground">
                            {use.detail}
                          </span>
                          <span className="shrink-0 text-muted-foreground">
                            {agoText(use.at, now)}
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          )
        })}
        <p className="text-2xs text-muted-foreground">
          Claude 창의 작업 기록에서 읽습니다. 다른 AI 창의 사용은 아직 보이지 않습니다.
        </p>
      </div>
    </div>
  )
}
