import { useEffect, useMemo, useState } from 'react'
import { useSavedState } from './use-saved-state'
import { Cpu, Workflow } from 'lucide-react'
import { cn } from '@/lib/utils'
import { buildAgentGraph, type GraphNode, type GraphWindow } from './agent-graph-model'
import { AgentGraphInspector } from './AgentGraphInspector'
import { AgentGraphSidebar } from './AgentGraphSidebar'
import { GitGraphBody } from './GitGraphBody'
import { BUCKET_LABELS } from './board-agent-labels'
import { useDuduAdeStore } from './dudu-ade-store'
import { useNow } from './use-now'

const EMPTY_NOTE =
  '이 보드에는 터미널 창이 없습니다. "캔버스로"를 눌러 돌아간 뒤 "+ 추가"나 "보드에 없는 창 추가"로 창을 올리면 여기에 노드로 나타납니다.'

const BUCKET_STYLE: Record<GraphNode['bucket'], string> = {
  working: 'text-emerald-400 border-emerald-700/70',
  attention: 'text-amber-300 border-amber-600',
  waiting: 'text-muted-foreground border-border'
}

/**
 * The board's windows folded into an agent graph: nodes keep the board's arrangement, lines are its links and
 * sub-agent spawns. A click shows the details beside it; a double click goes back to that window's card.
 */
export function AgentGraphView({
  windows,
  links,
  liveFlows,
  onOpenWindow,
  onOpenFile,
  integratedByDefault = false
}: {
  windows: GraphWindow[]
  links: { from: string; to: string; label?: string; rule?: string }[]
  liveFlows: { from: string; to: string }[]
  onOpenWindow: (key: string) => void
  onOpenFile: (path: string) => void
  /** Code boards open with the workspace list and git flow beside the graph. */
  integratedByDefault?: boolean
}): React.JSX.Element {
  const activity = useDuduAdeStore((s) => s.agentActivity)
  const now = useNow(30_000)
  const graph = useMemo(
    () => buildAgentGraph({ windows, links, liveFlows, activity, now }),
    [windows, links, liveFlows, activity, now]
  )
  const [selected, setSelected] = useState<string | null>(null)
  const [integrated, setIntegrated] = useSavedState(
    integratedByDefault ? 'graph.integrated.code' : 'graph.integrated',
    integratedByDefault
  )
  const [repoPath, setRepoPath] = useState<string | undefined>(undefined)
  // Picking an agent shows the history of the repository it works in.
  const pick = (id: string): void => {
    setSelected(id)
    const repo = graph.nodes.find((n) => n.id === id)?.activity[0]?.repo
    if (repo) {
      setRepoPath(repo)
    }
  }
  const node = graph.nodes.find((n) => n.id === selected) ?? null
  const byId = new Map(graph.nodes.map((n) => [n.id, n]))
  const attention = graph.nodes.filter((n) => n.bucket === 'attention' && !n.sub)
  // Esc leaves the graph, as it closes other overlays.
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        useDuduAdeStore.getState().setBoardView('canvas')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div data-board-ui className="absolute inset-0 z-[5] flex bg-background">
      {integrated ? (
        <>
          <AgentGraphSidebar
            windows={windows}
            selectedKey={selected}
            onSelect={(id, repo) => {
              setSelected(id)
              setRepoPath(repo)
            }}
          />
          <div className="flex w-[360px] shrink-0 flex-col border-r border-border bg-card">
            <div className="px-3 pt-3 pb-1.5 text-2xs font-semibold text-muted-foreground">
              Git 흐름
            </div>
            <div className="min-h-0 flex-1">
              <GitGraphBody repoPath={repoPath} onRepo={setRepoPath} />
            </div>
          </div>
        </>
      ) : null}
      <div className="relative min-w-0 flex-1 overflow-auto scrollbar-sleek bg-[radial-gradient(var(--border)_1px,transparent_1px)] [background-size:18px_18px]">
        <div className="sticky top-0 left-0 z-10 flex items-center gap-3 px-4 pt-3 pb-2 text-xs">
          <span className="font-semibold">에이전트 그래프</span>
          <span className="flex overflow-hidden rounded-md border border-border">
            {([true, false] as const).map((value) => (
              <button
                key={String(value)}
                type="button"
                onClick={() => setIntegrated(value)}
                className={cn(
                  'px-2 py-0.5 text-2xs',
                  integrated === value ? 'bg-primary/15 text-foreground' : 'text-muted-foreground'
                )}
              >
                {value ? '통합 뷰' : '그래프만'}
              </button>
            ))}
          </span>
          {(['working', 'attention', 'waiting'] as const).map((bucket) => (
            <span
              key={bucket}
              className={cn('rounded-full border px-2 py-0.5 text-2xs', BUCKET_STYLE[bucket])}
            >
              {`${BUCKET_LABELS[bucket]} ${graph.nodes.filter((n) => n.bucket === bucket && !n.sub).length}`}
            </span>
          ))}
          <span className="text-2xs text-muted-foreground">
            두 번 누르면 그 창으로 돌아갑니다. Esc 로 캔버스로 돌아갑니다
          </span>
        </div>
        {graph.nodes.length === 0 ? (
          <div className="p-8 text-sm leading-relaxed text-muted-foreground">{EMPTY_NOTE}</div>
        ) : null}
        <div className="relative" style={{ width: graph.width, height: graph.height }}>
          <svg
            width={graph.width}
            height={graph.height}
            className="pointer-events-none absolute inset-0"
          >
            <defs>
              <marker
                id="agent-graph-arrow"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto"
              >
                <path d="M0 0L10 5L0 10z" fill="var(--primary)" />
              </marker>
            </defs>
            {graph.edges.map((edge, edgeIndex) => {
              const a = byId.get(edge.from)
              const b = byId.get(edge.to)
              if (!a || !b) {
                return null
              }
              const spawn = edge.kind === 'spawn'
              const x1 = spawn ? a.x + a.w / 2 : a.x + a.w
              const y1 = spawn ? a.y + a.h : a.y + a.h / 2
              const x2 = spawn ? b.x + b.w / 2 : b.x
              const y2 = spawn ? b.y : b.y + b.h / 2
              const midX = (x1 + x2) / 2
              const midY = (y1 + y2) / 2
              return (
                <g key={`${edge.from}>${edge.to}#${edgeIndex}`}>
                  <path
                    d={
                      spawn
                        ? `M${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`
                        : `M${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`
                    }
                    stroke="var(--primary)"
                    strokeOpacity={edge.live ? 1 : 0.55}
                    strokeWidth={edge.live ? 3 : 2}
                    strokeDasharray={spawn ? '5 4' : undefined}
                    fill="none"
                    markerEnd={spawn ? undefined : 'url(#agent-graph-arrow)'}
                  />
                  {edge.label ? (
                    <text
                      x={midX}
                      y={midY - 6}
                      textAnchor="middle"
                      className="fill-primary text-[10px]"
                    >
                      {edge.label}
                    </text>
                  ) : null}
                </g>
              )
            })}
          </svg>
          {graph.nodes.map((n) => {
            const latest = n.activity[0]
            return (
              <button
                key={n.id}
                type="button"
                onClick={() => pick(n.id)}
                onDoubleClick={() => onOpenWindow(n.key)}
                className={cn(
                  'absolute flex flex-col gap-1 rounded-xl border bg-card px-2.5 py-2 text-left shadow-md transition-colors hover:border-primary',
                  n.sub && 'border-dashed bg-card/80',
                  n.bucket === 'attention' && 'border-amber-600 bg-amber-950/30',
                  selected === n.id && 'border-primary ring-1 ring-primary/40'
                )}
                style={{ left: n.x, top: n.y, width: n.w, height: n.h }}
              >
                <span className="flex items-center gap-1.5 text-2xs text-muted-foreground">
                  {n.bucket === 'working' ? (
                    <span className="size-2 animate-pulse rounded-full bg-emerald-400" />
                  ) : null}
                  {n.sub ? <Workflow className="size-3" /> : <Cpu className="size-3" />}
                  <span className="truncate">
                    {n.sub ? '하위 에이전트' : (n.model ?? '에이전트')}
                  </span>
                  <span
                    className={cn(
                      'ml-auto shrink-0 rounded-full border px-1.5 text-[10px]',
                      BUCKET_STYLE[n.bucket]
                    )}
                  >
                    {BUCKET_LABELS[n.bucket]}
                  </span>
                </span>
                <span className="truncate text-xs font-semibold">{n.label}</span>
                {latest && !n.sub ? (
                  <span className="truncate font-mono text-[10.5px] text-muted-foreground">{`${latest.repoName} / ${latest.branch}`}</span>
                ) : null}
                {latest ? (
                  <span className="truncate font-mono text-[10.5px]">{`▸ ${latest.files[0]?.path.split('/').pop() ?? ''}`}</span>
                ) : null}
              </button>
            )
          })}
        </div>
      </div>
      <AgentGraphInspector
        node={node}
        attention={attention}
        onSelect={pick}
        onOpenWindow={onOpenWindow}
        onOpenFile={onOpenFile}
      />
    </div>
  )
}
