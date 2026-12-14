import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, ChevronUp, SquareTerminal, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { isImeOwnedKeyboardEvent } from '@/lib/ime-composition-keyboard-event'
import type { BoardLink } from './board-layout-state'
import { BoardLinkEditor } from './BoardLinkEditor'
import type { BoardTerminal } from './board-terminal-listing'
import { useDuduAdeStore } from './dudu-ade-store'
import { CODE_APPS, openOutput, type CodeApp } from './node-outputs'
import type { BoardRelay } from './relay'
import { quickSend } from './relay-actions'
import { removeEdge, unpinTool } from './relay-edit'
import { relayRelations } from './relay-process'
import { OUTPUT_ICON, type NodeCardView } from './RelayNodeCard'
import { RelayNodeSettings } from './RelayNodeSettings'
import { RelayProgress } from './RelayProgress'
import { RelaySkills } from './RelaySkills'
import { RelayToolDetail } from './RelayToolDetail'
import { RISK_LABEL } from './relay-evidence'
import { useToolUses } from './use-outside-tools'
import type { OutsideTool } from '../../../../shared/dudu-ade-code-board'
import type { BoardTerminalMeta } from './use-board-terminals'

type View = NodeCardView & { terminal?: BoardTerminal; paneKey?: string }

/** Places the popover beside its anchor, flipping to the left near the screen's edge; follows scroll and zoom. */
function usePlacement(
  selected: string,
  ref: React.RefObject<HTMLDivElement | null>
): React.CSSProperties {
  const [style, setStyle] = useState<React.CSSProperties>({ visibility: 'hidden' })
  const anchorId = selected.startsWith('outs:') ? selected.slice(5) : selected
  useLayoutEffect(() => {
    const place = (): void => {
      const anchor = document.querySelector(`[data-relay-anchor="${CSS.escape(anchorId)}"]`)
      const pop = ref.current
      if (!anchor || !pop) {
        return
      }
      const r = anchor.getBoundingClientRect()
      const { offsetWidth: w, offsetHeight: h } = pop
      let left = r.right + 10
      if (left + w > window.innerWidth - 8) {
        left = Math.max(8, r.left - 10 - w)
      }
      const top = Math.max(8, Math.min(r.top, window.innerHeight - h - 8))
      setStyle((old) => (old.left === left && old.top === top ? old : { left, top }))
    }
    place()
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    const timer = setInterval(place, 300)
    return () => {
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
      clearInterval(timer)
    }
  }, [anchorId, ref])
  return style
}

/**
 * Everything a click in the flow opens, as a card beside what was clicked: a node (status, recent work, a direct
 * instruction, then its settings on demand), a line's relation, a node's outputs, a tool or a sub-agent.
 */
export function RelayPopover({
  relay,
  selected,
  views,
  terminals,
  meta,
  codeApp,
  setCodeApp,
  applyLink,
  onClose
}: {
  relay: BoardRelay
  selected: string
  views: Map<string, View>
  terminals: BoardTerminal[]
  meta: Map<string, BoardTerminalMeta>
  codeApp: CodeApp
  setCodeApp: (app: CodeApp) => void
  applyLink: (link: BoardLink) => void
  onClose: () => void
}): React.JSX.Element | null {
  const ref = useRef<HTMLDivElement>(null)
  const style = usePlacement(selected, ref)
  const activity = useDuduAdeStore((s) => s.agentActivity)
  const links = useDuduAdeStore((s) => s.board.links)
  const names = useDuduAdeStore((s) => s.board.names)
  const updateBoard = useDuduAdeStore((s) => s.updateBoard)
  const focusCard = useDuduAdeStore((s) => s.focusCard)
  const toolUses = useToolUses()
  const [more, setMore] = useState(false)
  const [text, setText] = useState('')
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5_000)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    const onDown = (event: PointerEvent): void => {
      const target = event.target as Element | null
      if (!ref.current?.contains(target) && !target?.closest('[data-relay-anchor]')) {
        // Let an input being edited save on blur before the popover goes away.
        const active = document.activeElement
        if (active instanceof HTMLElement && ref.current?.contains(active)) {
          active.blur()
        }
        onClose()
      }
    }
    window.addEventListener('pointerdown', onDown, true)
    return () => window.removeEventListener('pointerdown', onDown, true)
  }, [onClose])

  const close = (
    <button
      type="button"
      onClick={onClose}
      aria-label="닫기"
      className="rounded p-0.5 text-muted-foreground hover:bg-muted"
    >
      <X className="size-3.5" />
    </button>
  )
  let body: React.JSX.Element | null = null
  const view = views.get(selected.startsWith('outs:') ? selected.slice(5) : selected)

  if (selected.startsWith('edge:')) {
    const [from, to] = selected.slice(5).split('>')
    const relation = relayRelations(relay, links).find((r) => r.from === from && r.to === to)
    const role = (id: string): string => relay.nodes.find((n) => n.id === id)?.role ?? id
    body = relation ? (
      <>
        <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold">
          연결: {role(from)} {relation.twoWay ? '⇄' : '→'} {role(to)}
          {relation.auto && (
            <span className="rounded bg-primary/15 px-1 text-[9px] text-primary">자동 정의</span>
          )}
          <span className="flex-1" />
          {close}
        </div>
        {relation.link ? (
          <BoardLinkEditor
            link={relation.link}
            names={names}
            onUpdate={(patch) =>
              updateBoard((board) => ({
                links: board.links.map((l) => (l.id === relation.link!.id ? { ...l, ...patch } : l))
              }))
            }
            onApply={() => applyLink(relation.link!)}
            onDelete={() => {
              removeEdge(from, to)
              onClose()
            }}
          />
        ) : (
          <div className="flex w-72 flex-col gap-1.5 text-xs">
            <p className="text-muted-foreground">{relation.rule}</p>
            <p className="text-2xs text-muted-foreground">
              두 노드에 터미널을 연결하면 이 관계를 고치고 적용할 수 있습니다.
            </p>
            <Button
              size="xs"
              variant="ghost"
              className="self-start"
              onClick={() => removeEdge(from, to)}
            >
              연결선 지우기
            </Button>
          </div>
        )}
      </>
    ) : null
  } else if (selected.startsWith('outs:') && view) {
    body = (
      <div className="flex w-72 flex-col gap-1 text-xs">
        <div className="mb-1 flex items-center font-semibold">
          {view.node.role} 산출물 {view.outputs.length}개<span className="flex-1" />
          {close}
        </div>
        {view.outputs.map((output) => {
          const meta = OUTPUT_ICON[output.kind]
          return (
            <button
              key={output.id}
              type="button"
              onClick={() => void openOutput(output, codeApp)}
              title={output.location}
              className="flex items-center gap-1.5 rounded px-1 py-0.5 text-left hover:bg-muted"
            >
              <meta.icon className={cn('size-3.5 shrink-0', meta.tone)} />
              <span className="min-w-0 flex-1 truncate">{output.name}</span>
              <span className="text-2xs text-muted-foreground">{meta.label}</span>
            </button>
          )
        })}
        <label className="mt-1 flex items-center gap-1.5 border-t border-border pt-1.5 text-2xs text-muted-foreground">
          코드 파일 여는 앱
          <select
            value={codeApp}
            onChange={(e) => setCodeApp(e.target.value as CodeApp)}
            className="h-6 rounded border border-border bg-transparent px-1"
          >
            {CODE_APPS.map((app) => (
              <option key={app.id} value={app.id}>
                {app.label}
                {app.id === 'code' ? ' (기본)' : ''}
              </option>
            ))}
          </select>
        </label>
      </div>
    )
  } else if (selected.startsWith('tool:')) {
    const tool = selected.slice(5) as OutsideTool
    body = (
      <div className="w-80">
        <div className="flex justify-end">{close}</div>
        <RelayToolDetail
          pinned={!!relay.pinnedTools?.includes(tool)}
          onUnpin={() => {
            unpinTool(tool)
            onClose()
          }}
          tool={tool}
          repoPath={relay.worktreePath}
          terminals={terminals}
          now={now}
        />
      </div>
    )
  } else if (selected.startsWith('sub:')) {
    const sub = activity.find((entry) => `sub:${entry.paneKey}:${entry.subagent?.id}` === selected)
    body = sub ? (
      <div className="w-72">
        <div className="flex justify-end">{close}</div>
        <RelayProgress
          title={`${[...views.values()].find((v) => v.paneKey === sub.paneKey)?.node.role ?? '노드'} 노드의 서브에이전트`}
          entries={[sub]}
          now={now}
        />
      </div>
    ) : null
  } else if (view) {
    const { node, terminal } = view
    const send = async (): Promise<void> => {
      if (text.trim() && (await quickSend(node, text.trim(), terminals))) {
        setText('')
      }
    }
    body = (
      <div className="flex w-80 flex-col gap-2 text-xs">
        <div className="flex items-center gap-1.5">
          <span className="font-semibold">{node.role}</span>
          {node.conductor && (
            <span className="rounded bg-primary/15 px-1 text-[9px] text-primary">헤드</span>
          )}
          <span className="flex-1" />
          {terminal && (
            <Button size="xs" variant="outline" onClick={() => focusCard(terminal.key)}>
              <SquareTerminal className="size-3" />
              터미널
            </Button>
          )}
          {close}
        </div>
        <p className="text-2xs text-muted-foreground">{view.status}</p>
        {terminal && (
          <>
            <RelayProgress
              title={view.terminalName ?? node.role}
              status={meta.get(terminal.key)?.status}
              entries={activity.filter((entry) => entry.paneKey === view.paneKey)}
              now={now}
            />
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(event) => {
                if (
                  event.key === 'Enter' &&
                  (event.metaKey || event.ctrlKey) &&
                  !isImeOwnedKeyboardEvent(event)
                ) {
                  event.preventDefault()
                  void send()
                }
              }}
              rows={2}
              placeholder={
                node.conductor
                  ? '헤드에게 상의하거나 "이대로 시작해줘" 라고 보내세요'
                  : '이 노드의 터미널에 바로 지시합니다'
              }
              className="w-full resize-none rounded-md border border-border bg-transparent px-2 py-1 text-xs"
            />
            <Button
              size="xs"
              className="self-start"
              disabled={!text.trim()}
              onClick={() => void send()}
            >
              보내기 (⌘ Enter)
            </Button>
            {node.evidence && (
              <div className="rounded-md border border-border p-2 text-2xs">
                <div className="mb-1 flex items-center gap-1.5 font-semibold">
                  증거 묶음
                  {node.evidence.risk && (
                    <span className="rounded bg-primary/15 px-1 text-primary">
                      위험도 {RISK_LABEL[node.evidence.risk]}
                    </span>
                  )}
                </div>
                <p className="text-muted-foreground">
                  바꾼 파일 {node.evidence.files.length}개
                  {node.evidence.files.length > 0
                    ? `: ${node.evidence.files.slice(0, 3).join(', ')}`
                    : ''}
                </p>
                {node.evidence.tests && (
                  <p className="truncate text-muted-foreground" title={node.evidence.tests}>
                    테스트: {node.evidence.tests}
                  </p>
                )}
                {node.evidence.needsHuman.map((line) => (
                  <p key={line} className="text-primary">
                    확인 필요: {line}
                  </p>
                ))}
              </div>
            )}
            <RelaySkills
              work={`${node.role} ${node.scope ?? ''} ${node.ask ?? relay.goal}`}
              used={[
                ...new Set(
                  toolUses
                    .filter((use) => use.tool === 'skill' && use.paneKey === view.paneKey)
                    .map((use) => use.detail)
                )
              ]}
              terminal={terminal}
              canSend={view.tone.includes('orange') || view.tone.includes('sky')}
            />
            <button
              type="button"
              onClick={() => setMore(!more)}
              className="flex items-center gap-0.5 self-start text-2xs text-primary"
            >
              {more ? <ChevronUp className="size-3" /> : <ChevronDown className="size-3" />}
              {more ? '설정 접기' : '설정 더 보기'}
            </button>
          </>
        )}
        {(more || !terminal) && (
          <RelayNodeSettings relay={relay} node={node} terminal={terminal} terminals={terminals} />
        )}
      </div>
    )
  }
  if (!body) {
    return null
  }
  return createPortal(
    <div
      ref={ref}
      data-board-card
      onPointerDown={(event) => event.stopPropagation()}
      style={style}
      className="fixed z-50 max-h-[calc(100vh-16px)] overflow-auto scrollbar-sleek rounded-xl border border-primary/40 bg-background p-3 shadow-2xl"
    >
      {body}
    </div>,
    document.body
  )
}
