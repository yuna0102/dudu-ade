import { useEffect, useRef, useState } from 'react'
import { Check, GitFork, Pause, RotateCcw } from 'lucide-react'
import { cn } from '@/lib/utils'
import { paneKeyOf } from './board-agent-labels'
import type { BoardTerminal } from './board-terminal-listing'
import { useDuduAdeStore } from './dudu-ade-store'
import type { BoardRelay } from './relay'
import { addLink, moveNode, removeLink, resetFlowLayout } from './relay-edit'
import {
  liveSubagents,
  NODE_H,
  NODE_W,
  PAD,
  relayFlowNodes,
  SUB_H,
  SUB_W,
  type FlowNode,
  type ToolInput
} from './relay-flow-layout'
import { iconOf } from './relay-icons'
import { agoText, TOOL_LIVE_MS, TOOL_META, TOOL_ORDER } from './outside-tools'
import { usePrState, useToolUses } from './use-outside-tools'

/** Agent colors: Claude warm, Gemini blue, Codex green, so the same model reads the same across the flow. */
const TONE: Record<string, string> = {
  claude: 'border-orange-400/70 text-orange-300',
  antigravity: 'border-sky-400/70 text-sky-300',
  codex: 'border-emerald-400/70 text-emerald-300'
}

/** Working mark: a small dot with a soft pulse, quieter than a spinner next to the link dot. */
function LiveDot(): React.JSX.Element {
  return (
    <span className="relative flex size-2 shrink-0">
      <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-50" />
      <span className="relative inline-flex size-2 rounded-full bg-primary" />
    </span>
  )
}

type Drag = { id: string; dx: number; dy: number; x: number; y: number; moved: boolean }
type Wire = { from: string; x: number; y: number }

/**
 * The relay drawn like a workflow. Drag a node to move it, drag its right dot onto another node to link them,
 * click a line to remove it, click a node to see its progress and edit it. Live sub-agents hang under their node.
 */
export function RelayFlow({
  relay,
  terminals,
  selected,
  onSelect
}: {
  relay: BoardRelay
  terminals: BoardTerminal[]
  selected: string | null
  onSelect: (id: string | null) => void
}): React.JSX.Element {
  const activity = useDuduAdeStore((s) => s.agentActivity)
  const [now, setNow] = useState(() => Date.now())
  // Sub-agent nodes appear and go away on their own, so the clock moves while the flow is shown.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5_000)
    return () => clearInterval(timer)
  }, [])
  const paneOf = (tabId?: string): string | undefined => {
    const terminal = terminals.find((t) => tabId && t.tabId === tabId)
    return terminal ? paneKeyOf(terminal) : undefined
  }
  const uses = useToolUses()
  const pr = usePrState(relay.worktreePath)
  // Which flow node each window is, so a tool call can be drawn from the node that made it.
  const nodeOfPane = new Map<string, string>()
  for (const [id, tabId] of [
    ['conductor', relay.conductorTab] as const,
    ...relay.steps.map((step) => [step.id, step.tabId] as const)
  ]) {
    const pane = paneOf(tabId)
    if (pane) {
      nodeOfPane.set(pane, id)
    }
  }
  const tools: ToolInput[] = TOOL_ORDER.flatMap((tool) => {
    const mine = uses
      .filter((use) => use.tool === tool && nodeOfPane.has(use.paneKey))
      .toSorted((a, b) => b.at - a.at)
    if (mine.length === 0 && !(tool === 'github' && pr.pr)) {
      return []
    }
    return [
      {
        tool,
        title: TOOL_META[tool].label,
        sub: tool === 'github' ? pr.label : `${mine[0].detail}, ${agoText(mine[0].at, now)}`,
        live: !!mine[0] && now - mine[0].at < TOOL_LIVE_MS,
        from: [...new Set(mine.map((use) => nodeOfPane.get(use.paneKey) ?? ''))]
      }
    ]
  })
  const { nodes, subs, edges } = relayFlowNodes(
    relay,
    (node) =>
      node.kind === 'step' || node.kind === 'conductor'
        ? liveSubagents(activity, paneOf(node.tabId), now)
        : [],
    tools
  )
  const box = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [wire, setWire] = useState<Wire | null>(null)
  const pos = (node: FlowNode): { x: number; y: number } =>
    drag?.id === node.id ? { x: drag.x, y: drag.y } : { x: node.x, y: node.y }
  const byId = new Map(nodes.map((node) => [node.id, { ...node, ...pos(node) }]))
  const local = (event: React.PointerEvent): { x: number; y: number } => {
    const rect = box.current?.getBoundingClientRect()
    return { x: event.clientX - (rect?.left ?? 0), y: event.clientY - (rect?.top ?? 0) }
  }
  const nodeAt = (x: number, y: number): FlowNode | undefined =>
    [...byId.values()].find((n) => x >= n.x && x <= n.x + NODE_W && y >= n.y && y <= n.y + NODE_H)
  const width =
    Math.max(...[...byId.values()].map((n) => n.x + NODE_W), ...subs.map((s) => s.x + SUB_W)) + PAD
  const height =
    Math.max(...[...byId.values()].map((n) => n.y + NODE_H), ...subs.map((s) => s.y + SUB_H)) + PAD

  const onMove = (event: React.PointerEvent): void => {
    const at = local(event)
    if (drag) {
      const x = Math.max(0, at.x - drag.dx)
      const y = Math.max(0, at.y - drag.dy)
      setDrag({
        ...drag,
        x,
        y,
        moved: drag.moved || Math.abs(x - drag.x) + Math.abs(y - drag.y) > 3
      })
    } else if (wire) {
      setWire({ ...wire, ...at })
    }
  }
  const onUp = (event: React.PointerEvent): void => {
    if (drag) {
      if (drag.moved) {
        moveNode(drag.id, { x: Math.round(drag.x), y: Math.round(drag.y) })
      } else {
        onSelect(selected === drag.id ? null : drag.id)
      }
      setDrag(null)
    } else if (wire) {
      const at = local(event)
      const target = nodeAt(at.x, at.y)
      if (target && target.id !== wire.from) {
        addLink(wire.from, target.id)
      }
      setWire(null)
    }
  }

  return (
    <div className="relative max-h-[360px] overflow-auto scrollbar-sleek rounded-lg border border-border bg-[radial-gradient(circle,rgba(255,255,255,0.07)_1px,transparent_1px)] [background-size:16px_16px]">
      {(relay.layout || relay.links) && (
        <button
          type="button"
          onClick={resetFlowLayout}
          className="sticky top-1 left-1 z-10 flex items-center gap-1 rounded-md border border-border bg-background px-1.5 py-0.5 text-2xs text-muted-foreground hover:bg-muted"
          title="옮긴 위치와 바꾼 연결선을 처음대로 돌립니다"
        >
          <RotateCcw className="size-3" />
          배치 처음대로
        </button>
      )}
      <div
        ref={box}
        className="relative touch-none"
        style={{ width, height }}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerLeave={() => {
          setDrag(null)
          setWire(null)
        }}
      >
        <svg className="absolute inset-0" width={width} height={height}>
          {edges.map(([a, b]) => {
            const from = byId.get(a)
            const to = byId.get(b)
            if (!from || !to) {
              return null
            }
            const x1 = from.x + NODE_W
            const y1 = from.y + NODE_H / 2
            const x2 = to.x
            const y2 = to.y + NODE_H / 2
            const mid = (x1 + x2) / 2
            const d = `M${x1},${y1} C${mid},${y1} ${mid},${y2} ${x2},${y2}`
            const live =
              to.state === 'running' || to.state === 'seen' || (to.kind === 'tool' && !!to.live)
            return (
              <g
                key={`${a}>${b}`}
                className="group cursor-pointer"
                onClick={() => removeLink(a, b)}
              >
                <title>눌러서 연결선 지우기</title>
                <path d={d} fill="none" stroke="transparent" strokeWidth={12} />
                <path
                  d={d}
                  fill="none"
                  strokeWidth={1.5}
                  strokeDasharray={to.state === 'waiting' ? '4 4' : live ? '6 4' : undefined}
                  className={cn(
                    'stroke-muted-foreground/50 group-hover:stroke-destructive',
                    live && 'animate-pulse stroke-primary'
                  )}
                />
                {to.kind === 'tool' && to.live && (
                  <circle r={3} className="fill-primary">
                    <animateMotion dur="1.4s" repeatCount="indefinite" path={d} />
                  </circle>
                )}
              </g>
            )
          })}
          {subs.map((sub) => {
            const parent = byId.get(sub.parent)
            return parent ? (
              <path
                key={`${sub.id}-line`}
                d={`M${parent.x + 14},${parent.y + NODE_H} V${sub.y + SUB_H / 2} H${sub.x}`}
                fill="none"
                strokeDasharray="3 3"
                className="stroke-muted-foreground/50"
              />
            ) : null
          })}
          {wire && byId.get(wire.from) && (
            <path
              d={`M${byId.get(wire.from)!.x + NODE_W},${byId.get(wire.from)!.y + NODE_H / 2} L${wire.x},${wire.y}`}
              strokeDasharray="4 3"
              className="stroke-primary"
            />
          )}
        </svg>
        {[...byId.values()].map((node) => {
          const Icon =
            node.tool && !relay.icons?.[node.id]
              ? TOOL_META[node.tool].icon
              : iconOf(node.icon, 'bot')
          return (
            <div
              key={node.id}
              role="button"
              tabIndex={0}
              onPointerDown={(event) => {
                const at = local(event)
                setDrag({
                  id: node.id,
                  dx: at.x - node.x,
                  dy: at.y - node.y,
                  x: node.x,
                  y: node.y,
                  moved: false
                })
              }}
              onKeyDown={(event) => event.key === 'Enter' && onSelect(node.id)}
              title={`${node.sub}\n누르면 진행 상황과 편집, 끌면 위치 이동`}
              style={{ left: node.x, top: node.y, width: NODE_W, height: NODE_H }}
              className={cn(
                'absolute flex cursor-grab items-center gap-2 rounded-xl border-2 bg-background px-2 text-left shadow-sm select-none active:cursor-grabbing',
                node.tool
                  ? TOOL_META[node.tool].tone
                  : node.agent
                    ? TONE[node.agent]
                    : node.kind === 'done'
                      ? 'border-primary text-primary'
                      : 'border-border text-foreground',
                node.kind === 'proposal' && 'border-dashed',
                selected === node.id && 'ring-2 ring-primary'
              )}
            >
              <Icon className="size-5 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-semibold text-foreground">
                  {node.title}
                </span>
                <span className="block truncate text-2xs">{node.sub}</span>
              </span>
              {node.state && (
                <span
                  className="absolute -top-2 right-3 flex size-4 items-center justify-center rounded-full border border-border bg-background"
                  title={
                    node.state === 'done'
                      ? '끝남'
                      : node.state === 'waiting'
                        ? '확인 대기'
                        : '진행 중'
                  }
                >
                  {node.state === 'done' && <Check className="size-2.5 text-primary" />}
                  {node.state === 'waiting' && <Pause className="size-2.5 text-muted-foreground" />}
                  {(node.state === 'running' || node.state === 'seen') && <LiveDot />}
                </span>
              )}
              {node.kind !== 'done' && (
                <span
                  onPointerDown={(event) => {
                    event.stopPropagation()
                    setWire({ from: node.id, ...local(event) })
                  }}
                  title="끌어서 다른 노드에 놓으면 연결선이 생깁니다"
                  className="absolute top-1/2 -right-[7px] size-3 -translate-y-1/2 cursor-crosshair rounded-full border-2 border-current bg-background"
                />
              )}
            </div>
          )
        })}
        {subs.map((sub) => (
          <button
            key={sub.id}
            type="button"
            onClick={() => onSelect(selected === sub.id ? null : sub.id)}
            title={sub.activity.subagent?.description}
            style={{ left: sub.x, top: sub.y, width: SUB_W, height: SUB_H }}
            className={cn(
              'absolute flex animate-in items-center gap-1.5 rounded-lg border border-dashed border-border bg-background px-1.5 text-left text-2xs fade-in',
              selected === sub.id && 'ring-2 ring-primary'
            )}
          >
            <GitFork className="size-3 shrink-0 text-primary" />
            <span className="min-w-0 flex-1 truncate">
              {sub.activity.subagent?.description ?? '서브에이전트'}
            </span>
            <LiveDot />
          </button>
        ))}
      </div>
    </div>
  )
}
