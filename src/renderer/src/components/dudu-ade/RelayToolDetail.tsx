import { cn } from '@/lib/utils'
import type { OutsideTool } from '../../../../shared/dudu-ade-code-board'
import { paneKeyOf } from './board-agent-labels'
import type { BoardTerminal } from './board-terminal-listing'
import { cardDisplayTitle } from './BoardTerminalCard'
import { useDuduAdeStore } from './dudu-ade-store'
import { agoText, TOOL_META } from './outside-tools'
import { usePrState, useToolUses } from './use-outside-tools'

const PR_TONE = {
  run: 'text-amber-300',
  ok: 'text-emerald-300',
  bad: 'text-red-300',
  idle: 'text-muted-foreground'
}

/** A tool node opened: the PR state for GitHub, and who used the tool for what, newest first; a row jumps to the window. */
export function RelayToolDetail({
  tool,
  repoPath,
  terminals,
  now,
  pinned,
  onUnpin
}: {
  pinned: boolean
  onUnpin: () => void
  tool: OutsideTool
  repoPath: string
  terminals: BoardTerminal[]
  now: number
}): React.JSX.Element {
  const uses = useToolUses()
  const pr = usePrState(tool === 'github' ? repoPath : undefined)
  const names = useDuduAdeStore((s) => s.board.names)
  const focusCard = useDuduAdeStore((s) => s.focusCard)
  const byPane = new Map(terminals.map((t) => [paneKeyOf(t), t]))
  const mine = uses
    .filter((use) => use.tool === tool && byPane.has(use.paneKey))
    .toSorted((a, b) => b.at - a.at)
  const Icon = TOOL_META[tool].icon
  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-border p-2 text-xs">
      <div className="flex items-center gap-2">
        <Icon className="size-4" />
        <span className="font-semibold">{`${TOOL_META[tool].label} 사용 현황`}</span>
        {tool === 'github' && (
          <span className={cn('ml-auto text-2xs font-medium', PR_TONE[pr.tone])}>{pr.label}</span>
        )}
        {pinned && (
          <button
            type="button"
            onClick={onUnpin}
            className={cn(
              'rounded px-1.5 text-2xs text-muted-foreground hover:bg-muted',
              tool !== 'github' && 'ml-auto'
            )}
          >
            흐름에서 빼기
          </button>
        )}
      </div>
      {tool === 'github' && pr.pr && (
        <div className="text-2xs text-muted-foreground">
          {`${pr.branch ?? ''}  CI: ${pr.pr.checks ?? '없음'}  리뷰: ${pr.pr.review ?? '없음'}`}
        </div>
      )}
      {mine.length === 0 ? (
        <div className="text-2xs text-muted-foreground">
          최근 30분 동안 이 릴레이의 창이 쓴 기록이 없습니다
        </div>
      ) : (
        <ul className="flex flex-col gap-0.5">
          {mine.slice(0, 8).map((use) => {
            const terminal = byPane.get(use.paneKey)
            return (
              <li key={`${use.paneKey}-${use.at}-${use.detail}`}>
                <button
                  type="button"
                  onClick={() => terminal && focusCard(terminal.key)}
                  className="flex w-full gap-2 text-left text-2xs hover:underline"
                >
                  <span className="shrink-0 font-medium">
                    {terminal ? cardDisplayTitle(terminal, names) : '창'}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-mono text-muted-foreground">
                    {use.detail}
                  </span>
                  <span className="shrink-0 text-muted-foreground">{agoText(use.at, now)}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
