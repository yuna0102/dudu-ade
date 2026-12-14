import { useEffect, useMemo, useState } from 'react'
import { Clock, GitCommitHorizontal, GitPullRequest, RefreshCw, User } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { GitGraph, GitGraphPr } from '../../../../shared/dudu-ade-code-board'
import { layoutGitGraph } from './git-graph-layout'
import { useAppStore } from '@/store'
import { useDuduAdeStore } from './dudu-ade-store'
import { useWorktreeChoices, WorktreeOptions } from './worktree-choices'

const POLL_MS = 30_000
const ROW = 30
const LANE = 14
const COLORS = ['#9a9ca3', '#8b6cf0', '#f2c94c', '#3fa7d6', '#5fd39a', '#ff8a65', '#e879f9']
const PR_STATE: Record<GitGraphPr['state'], string> = {
  OPEN: '열림',
  MERGED: '병합됨',
  CLOSED: '닫힘'
}
const CHECKS: Record<NonNullable<GitGraphPr['checks']>, [string, string]> = {
  pass: ['시험 통과', 'text-emerald-400 border-emerald-700'],
  fail: ['시험 실패', 'text-red-400 border-red-800'],
  running: ['시험 중', 'text-amber-300 border-amber-700']
}

const ago = (at: number): string => {
  const minutes = Math.round((Date.now() - at) / 60_000)
  return minutes < 1
    ? '방금'
    : minutes < 60
      ? `${minutes}분 전`
      : minutes < 1440
        ? `${Math.round(minutes / 60)}시간 전`
        : `${Math.round(minutes / 1440)}일 전`
}

/** Branches and merges of one repository drawn as lanes, with PR and test state, and which agents work where. */
export function GitGraphBody({
  repoPath,
  onRepo
}: {
  repoPath: string | undefined
  onRepo: (repoPath: string) => void
}): React.JSX.Element {
  const repos = useWorktreeChoices()
  const activeWorktreeId = useAppStore((s) => s.activeWorktreeId)
  // Until one is picked, follow the workspace the user is in.
  const path =
    repoPath ?? repos.find((repo) => repo.id === activeWorktreeId)?.path ?? repos[0]?.path
  const activity = useDuduAdeStore((s) => s.agentActivity)
  const [graph, setGraph] = useState<GitGraph | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!path) {
      return
    }
    let cancelled = false
    setGraph(null)
    setOpen(null)
    const load = (): void => {
      if (document.visibilityState === 'hidden') {
        return
      }
      void window.api.shell
        .duduAdeGitGraph?.(path)
        .then((next) => !cancelled && setGraph(next))
        .catch(() => !cancelled && setGraph({ error: 'Git 기록을 읽지 못했습니다' }))
    }
    load()
    const interval = setInterval(load, POLL_MS)
    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [path, tick])
  const layout = useMemo(
    () => (graph && 'commits' in graph ? layoutGitGraph(graph.commits) : null),
    [graph]
  )
  const prOf = (branch: string): GitGraphPr | undefined =>
    graph && 'prs' in graph
      ? graph.prs.find((pr) => pr.branch === branch.replace(/^origin\//, ''))
      : undefined
  const agentsOn = (branch: string): string[] => [
    ...new Set(
      activity
        .filter(
          (a) =>
            path &&
            (path === a.repo || path.startsWith(`${a.repo}/`) || a.repo.startsWith(`${path}/`)) &&
            a.branch === branch
        )
        .map((a) => a.subagent?.description ?? a.paneKey)
    )
  ]
  const width = (layout?.lanes ?? 1) * LANE + 12
  // Details sit below the list, so opening one never shifts the rows away from their lanes.
  const pickedRow = layout?.rows.find((row) => row.commit.hash === open)
  const picked = pickedRow
    ? {
        row: pickedRow,
        pr: pickedRow.commit.refs
          .filter((ref) => !ref.startsWith('#'))
          .map(prOf)
          .find(Boolean)
      }
    : null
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
        <span className="text-2xs text-muted-foreground">최근 100개</span>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="새로 고침"
          title="새로 고침"
          onClick={() => setTick((t) => t + 1)}
        >
          <RefreshCw />
        </Button>
      </div>
      {!path ? (
        <div className="p-3 text-muted-foreground">열린 저장소가 없습니다</div>
      ) : !graph ? (
        <div className="flex flex-1 items-center justify-center gap-2 text-sm text-muted-foreground">
          <RefreshCw className="size-4 animate-spin" />
          Git 기록을 읽는 중입니다
        </div>
      ) : 'error' in graph ? (
        <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
          {`${graph.error}. 위 목록에서 다른 저장소를 골라 주세요.`}
        </div>
      ) : graph.commits.length === 0 ? (
        <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
          이 저장소에는 아직 커밋이 없습니다
        </div>
      ) : (
        <div className="scrollbar-sleek relative min-h-0 flex-1 overflow-auto">
          <svg
            width={width}
            height={layout!.rows.length * ROW}
            className="pointer-events-none absolute top-0 left-0"
          >
            {layout!.rows.map((row, i) =>
              row.edges.map((edge, k) => {
                const x1 = 8 + edge.from * LANE
                const x2 = 8 + edge.to * LANE
                const y1 = i * ROW + ROW / 2
                const y2 = y1 + ROW
                return (
                  <path
                    key={`${i}-${k}`}
                    d={`M${x1} ${y1} C ${x1} ${y1 + ROW * 0.6}, ${x2} ${y2 - ROW * 0.6}, ${x2} ${y2}`}
                    stroke={COLORS[(edge.from === row.lane ? edge.to : edge.from) % COLORS.length]}
                    strokeWidth={2.5}
                    fill="none"
                  />
                )
              })
            )}
            {layout!.rows.map((row, i) => (
              <circle
                key={row.commit.hash}
                cx={8 + row.lane * LANE}
                cy={i * ROW + ROW / 2}
                r={4.5}
                fill={COLORS[row.lane % COLORS.length]}
                stroke="var(--background)"
                strokeWidth={2}
              />
            ))}
          </svg>
          {layout!.rows.map((row) => {
            const branches = row.commit.refs.filter((ref) => !ref.startsWith('#'))
            const pr = branches.map(prOf).find(Boolean)
            const agents = branches.flatMap(agentsOn)
            const expanded = open === row.commit.hash
            return (
              <div key={row.commit.hash}>
                <button
                  type="button"
                  onClick={() => setOpen(expanded ? null : row.commit.hash)}
                  className={`flex w-full items-center gap-1.5 pr-2 text-left hover:bg-muted/40 ${expanded ? 'bg-muted/60' : ''}`}
                  style={{ height: ROW, paddingLeft: width + 4 }}
                >
                  {branches.slice(0, 2).map((ref) => (
                    <span
                      key={ref}
                      className="shrink-0 rounded border px-1 font-mono text-[10px]"
                      style={{
                        color: COLORS[row.lane % COLORS.length],
                        borderColor: COLORS[row.lane % COLORS.length]
                      }}
                    >
                      {ref}
                    </span>
                  ))}
                  <span className="min-w-0 flex-1 truncate">{row.commit.subject}</span>
                  {agents.length > 0 ? (
                    <span
                      className="shrink-0 rounded-full bg-emerald-500/15 px-1.5 text-[10px] text-emerald-400"
                      title={agents.join(', ')}
                    >
                      {`작업 중 ${agents.length}`}
                    </span>
                  ) : null}
                  {pr ? (
                    <span className="shrink-0 rounded-full border border-primary/60 px-1.5 text-[10px] text-primary">{`#${pr.number} ${PR_STATE[pr.state]}`}</span>
                  ) : null}
                  {pr?.checks ? (
                    <span
                      className={`shrink-0 rounded-full border px-1.5 text-[10px] ${CHECKS[pr.checks][1]}`}
                    >
                      {CHECKS[pr.checks][0]}
                    </span>
                  ) : null}
                  <span className="shrink-0 text-[10px] text-muted-foreground">
                    {ago(row.commit.at)}
                  </span>
                </button>
              </div>
            )
          })}
        </div>
      )}
      {picked ? (
        <div className="grid shrink-0 grid-cols-2 gap-x-4 gap-y-1 border-t border-border bg-muted/30 px-3 py-2 text-[11px]">
          <span className="flex items-center gap-2">
            <GitCommitHorizontal className="size-3.5 text-muted-foreground" />
            <span className="font-mono">{picked.row.commit.hash.slice(0, 10)}</span>
          </span>
          <span className="flex items-center gap-2">
            <User className="size-3.5 text-muted-foreground" />
            {picked.row.commit.author}
          </span>
          <span className="flex items-center gap-2">
            <Clock className="size-3.5 text-muted-foreground" />
            {new Date(picked.row.commit.at).toLocaleString('ko-KR')}
          </span>
          {picked.pr ? (
            <span className="flex items-center gap-2">
              <GitPullRequest className="size-3.5 text-muted-foreground" />
              {`#${picked.pr.number} ${PR_STATE[picked.pr.state]}${picked.pr.review ? `, ${picked.pr.review}` : ''}`}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
