import { useEffect, useRef, useState } from 'react'
import { GitFork, RotateCcw } from 'lucide-react'
import { cn } from '@/lib/utils'
import { isLinkApplied } from './board-link-send'
import type { BoardTerminal } from './board-terminal-listing'
import { useDuduAdeStore } from './dudu-ade-store'
import type { CodeApp, NodeOutput } from './node-outputs'
import { openOutput } from './node-outputs'
import type { BoardRelay } from './relay'
import { addEdge, moveNode, resetFlowLayout, setToolFrom } from './relay-edit'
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
import { relayRelations } from './relay-process'
import { linkColor, linkDash } from './link-style'
import { agoText, TOOL_LIVE_MS, TOOL_META, TOOL_ORDER } from './outside-tools'
import { LiveDot, RelayNodeCard, type NodeCardView } from './RelayNodeCard'
import { ModelChip } from './ModelChip'
import { usePrState, useToolUses } from './use-outside-tools'

type Drag = { id: string; dx: number; dy: number; x: number; y: number; moved: boolean }
type Wire = { from: string; x: number; y: number }
type Views = Map<string, NodeCardView & { terminal?: BoardTerminal; paneKey?: string }>

/**
 * The process drawn like a workflow. Drag a node to move it, drag its right dot onto another node to link them,
 * click a line's label to edit the relation, click a node for its popover. Live sub-agents hang under their node.
 */
export function RelayFlow({
  relay,
  views,
  codeApp,
  selected,
  onSelect
}: {
  relay: BoardRelay
  views: Views
  codeApp: CodeApp
  selected: string | null
  onSelect: (id: string | null) => void
}): React.JSX.Element {
  const activity = useDuduAdeStore((s) => s.agentActivity)
  const links = useDuduAdeStore((s) => s.board.links)
  const names = useDuduAdeStore((s) => s.board.names)
  const focusCard = useDuduAdeStore((s) => s.focusCard)
  const [now, setNow] = useState(() => Date.now())
  // Sub-agent nodes appear and go away on their own, so the clock moves while the flow is shown.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5_000)
    return () => clearInterval(timer)
  }, [])
  const uses = useToolUses()
  const pr = usePrState(relay.worktreePath)
  const nodeOfPane = new Map<string, string>()
  for (const [id, view] of views) {
    if (view.paneKey) {
      nodeOfPane.set(view.paneKey, id)
    }
  }
  const tools: ToolInput[] = TOOL_ORDER.flatMap((tool) => {
    const mine = uses
      .filter((use) => use.tool === tool && nodeOfPane.has(use.paneKey))
      .toSorted((a, b) => b.at - a.at)
    const pinned = relay.pinnedTools?.includes(tool)
    if (mine.length === 0 && !pinned && !(tool === 'github' && pr.pr)) {
      return []
    }
    const from = new Set(mine.map((use) => nodeOfPane.get(use.paneKey) ?? ''))
    if (relay.toolFrom?.[tool]) {
      from.add(relay.toolFrom[tool])
    }
    return [
      {
        tool,
        title: TOOL_META[tool].label,
        sub:
          tool === 'github'
            ? pr.label
            : mine[0]
              ? `${mine[0].detail}, ${agoText(mine[0].at, now)}`
              : '아직 사용 기록 없음',
        live: !!mine[0] && now - mine[0].at < TOOL_LIVE_MS,
        from: [...from].filter(Boolean)
      }
    ]
  })
  const relations = relayRelations(relay, links)
  const linkOfEdge = (a: string, b: string) =>
    relations.find((r) => r.from === a && r.to === b)?.link
  const { nodes, subs, edges } = relayFlowNodes(
    relay,
    relations.map((r): [string, string] => [r.from, r.to]),
    (node) => liveSubagents(activity, views.get(node.id)?.paneKey, now),
    tools
  )
  const box = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [wire, setWire] = useState<Wire | null>(null)
  const pos = (n: FlowNode): { x: number; y: number } =>
    drag?.id === n.id ? { x: drag.x, y: drag.y } : { x: n.x, y: n.y }
  const byId = new Map(nodes.map((n) => [n.id, { ...n, ...pos(n) }]))
  const local = (event: React.PointerEvent): { x: number; y: number } => {
    const rect = box.current?.getBoundingClientRect()
    // The relay card sits on the zoomed board, so screen pixels are scaled; divide back to flow pixels.
    const scale = rect && box.current?.offsetWidth ? rect.width / box.current.offsetWidth : 1
    return {
      x: (event.clientX - (rect?.left ?? 0)) / scale,
      y: (event.clientY - (rect?.top ?? 0)) / scale
    }
  }
  const nodeAt = (x: number, y: number): FlowNode | undefined =>
    [...byId.values()].find((n) => x >= n.x && x <= n.x + NODE_W && y >= n.y && y <= n.y + NODE_H)
  const all = [...byId.values()]
  const width =
    Math.max(320, ...all.map((n) => n.x + NODE_W), ...subs.map((s) => s.x + SUB_W)) + PAD
  const height =
    Math.max(120, ...all.map((n) => n.y + NODE_H + 12), ...subs.map((s) => s.y + SUB_H)) + PAD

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
      if (target?.tool) {
        setToolFrom(target.tool, wire.from)
      } else if (target && target.id !== wire.from) {
        addEdge(wire.from, target.id)
        onSelect(`edge:${wire.from}>${target.id}`)
      }
      setWire(null)
    }
  }
  const curve = (a: { x: number; y: number }, b: { x: number; y: number }): string => {
    const x1 = a.x + NODE_W
    const y1 = a.y + NODE_H / 2
    const x2 = b.x
    const y2 = b.y + NODE_H / 2
    const mid = (x1 + x2) / 2
    return `M${x1},${y1} C${mid},${y1} ${mid},${y2} ${x2},${y2}`
  }

  return (
    <div className="relative min-h-[160px] flex-1 overflow-auto scrollbar-sleek rounded-lg border border-border bg-[radial-gradient(circle,rgba(255,255,255,0.07)_1px,transparent_1px)] [background-size:16px_16px]">
      {relay.layout && (
        <button
          type="button"
          onClick={resetFlowLayout}
          className="sticky top-1 left-1 z-10 flex items-center gap-1 rounded-md border border-border bg-background px-1.5 py-0.5 text-2xs text-muted-foreground hover:bg-muted"
          title="옮긴 위치를 처음대로 돌립니다"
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
            const d = curve(from, to)
            const live =
              to.node?.state === 'running' || to.node?.state === 'seen' || (!!to.tool && !!to.live)
            return (
              <g
                key={`${a}>${b}`}
                className="cursor-pointer"
                onClick={() => !to.tool && onSelect(`edge:${a}>${b}`)}
              >
                <path d={d} fill="none" stroke="transparent" strokeWidth={12} />
                <path
                  d={d}
                  fill="none"
                  strokeWidth={2.5}
                  stroke={linkColor(linkOfEdge(a, b))}
                  strokeOpacity={live ? 1 : 0.75}
                  strokeDasharray={
                    to.node?.state === 'waiting'
                      ? '4 4'
                      : (linkDash(linkOfEdge(a, b)?.lineStyle) ?? (live ? '6 4' : undefined))
                  }
                  className={cn(live && 'animate-pulse')}
                />
                {to.tool && to.live && (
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
        {relations.map((r) => {
          const from = byId.get(r.from)
          const to = byId.get(r.to)
          if (!from || !to) {
            return null
          }
          const key = `edge:${r.from}>${r.to}`
          const pending = !!r.link && !isLinkApplied(r.link, names)
          return (
            <button
              key={key}
              type="button"
              data-relay-anchor={key}
              onClick={() => onSelect(selected === key ? null : key)}
              title={`${r.rule}\n눌러서 연결 관계 수정`}
              style={{
                left: (from.x + NODE_W + to.x) / 2,
                top: (from.y + to.y) / 2 + NODE_H / 2
              }}
              className={cn(
                'absolute z-[1] -translate-x-1/2 -translate-y-1/2 rounded-full border bg-background px-2 py-px text-[10px] whitespace-nowrap',
                selected === key
                  ? 'border-primary bg-primary text-primary-foreground'
                  : pending
                    ? 'border-dashed border-amber-500/70 text-amber-300'
                    : 'border-primary/40 text-primary'
              )}
            >
              {r.twoWay ? '⇄ ' : ''}
              {r.label}
            </button>
          )
        })}
        {all.map((n) => {
          const view = n.node ? views.get(n.id) : undefined
          const ToolIcon = n.tool ? TOOL_META[n.tool].icon : null
          return (
            <div
              key={n.id}
              role="button"
              tabIndex={0}
              data-relay-anchor={n.id}
              onPointerDown={(event) => {
                const at = local(event)
                setDrag({ id: n.id, dx: at.x - n.x, dy: at.y - n.y, x: n.x, y: n.y, moved: false })
              }}
              onKeyDown={(event) => event.key === 'Enter' && onSelect(n.id)}
              style={{ left: n.x, top: n.y, width: NODE_W, height: NODE_H }}
              className={cn(
                'absolute flex cursor-grab rounded-xl border-2 bg-background text-left shadow-sm select-none active:cursor-grabbing',
                view ? 'flex-col px-3.5 py-3' : 'items-center gap-2.5 px-3.5',
                n.tool ? TOOL_META[n.tool].tone : view?.tone,
                n.node && !n.node.cardKey && 'border-dashed',
                selected === n.id && 'ring-2 ring-primary'
              )}
            >
              {view ? (
                <RelayNodeCard
                  view={view}
                  onJump={view.node.cardKey ? () => focusCard(view.node.cardKey!) : undefined}
                  onOutput={(output: NodeOutput) => void openOutput(output, codeApp)}
                  onMoreOutputs={() => onSelect(`outs:${n.id}`)}
                  onPort={(event) => setWire({ from: n.id, ...local(event) })}
                  modelChip={
                    view.terminal ? (
                      <ModelChip terminal={view.terminal} model={view.agentModel} />
                    ) : undefined
                  }
                />
              ) : (
                ToolIcon && (
                  <>
                    <ToolIcon className="size-5 shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-semibold text-foreground">
                        {n.title}
                      </span>
                      <span className="block truncate text-2xs">{n.sub}</span>
                    </span>
                  </>
                )
              )}
            </div>
          )
        })}
        {subs.map((sub) => (
          <button
            key={sub.id}
            type="button"
            data-relay-anchor={sub.id}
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
