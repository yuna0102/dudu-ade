import { useCallback, useEffect, useState } from 'react'
import { ChevronRight, Maximize2, Minimize2, Play, Send, Workflow, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { isImeOwnedKeyboardEvent } from '@/lib/ime-composition-keyboard-event'
import type { BoardLink } from './board-layout-state'
import type { BoardTerminal } from './board-terminal-listing'
import { useDuduAdeStore } from './dudu-ade-store'
import type { CodeApp } from './node-outputs'
import { TOOL_META, TOOL_ORDER } from './outside-tools'
import { runningNodes, validRelay, type BoardRelay } from './relay'
import {
  finishRunning,
  handOut,
  headOutdated,
  setRelay,
  stopRelay,
  tellHead
} from './relay-actions'
import { addNode, dropProposal, editProposal, type NODE_PRESETS, pinTool } from './relay-edit'
import { RelayFlow } from './RelayFlow'
import { RelayPopover } from './RelayPopover'
import type { OutsideTool } from '../../../../shared/dudu-ade-code-board'
import type { BoardTerminalMeta } from './use-board-terminals'
import { useRelayViews } from './use-relay-views'
import { useRelayWatch } from './use-relay-watch'
import { resendNodes, stuckNodes } from './relay-resume'
import { useSavedState } from './use-saved-state'

/**
 * The relay over the board: a process whose nodes are the board's terminals. Run a goal from here or tell the head
 * terminal directly; either way the head splits it and each node's terminal gets its part.
 */
export function RelayBar({
  terminals,
  meta,
  applyLink,
  onHighlight
}: {
  terminals: BoardTerminal[]
  meta: Map<string, BoardTerminalMeta>
  applyLink: (link: BoardLink) => void
  /** Lights up the board terminal of the node picked in the flow. */
  onHighlight: (cardKey: string | null) => void
}): React.JSX.Element | null {
  useRelayWatch(terminals, meta)
  const saved = useDuduAdeStore((s) => s.board.relay)
  const relay = validRelay(saved)
  const outdated = !!saved && !relay
  useEffect(() => {
    // A relay saved in the old step format cannot be shown any more; say so once instead of dropping it silently.
    if (outdated) {
      useDuduAdeStore.getState().updateBoard(() => ({ relay: undefined }))
      toast(
        '예전 방식으로 만든 릴레이는 새 방식(노드 = 터미널)으로 바뀌어 다시 만들어야 합니다. 터미널은 그대로입니다'
      )
    }
  }, [outdated])
  if (!relay) {
    const start = terminals[0]
    return start ? (
      <button
        type="button"
        data-board-card
        onPointerDown={(event) => event.stopPropagation()}
        onClick={() => useDuduAdeStore.getState().setRelayFrom(start.key)}
        className="absolute top-14 right-3 z-30 flex items-center gap-1.5 rounded-full border border-border bg-background/95 px-3 py-1 text-xs text-muted-foreground shadow hover:text-foreground"
        title="보드의 터미널을 노드로 묶어 프로세스를 만듭니다. 헤드 터미널이 일을 나눠 맡깁니다"
      >
        <Workflow className="size-3.5 text-primary" />
        릴레이 시작
      </button>
    ) : null
  }
  return (
    <RelayPanel
      r={relay}
      terminals={terminals}
      meta={meta}
      applyLink={applyLink}
      onHighlight={onHighlight}
    />
  )
}

function RelayPanel({
  r,
  terminals,
  meta,
  applyLink,
  onHighlight
}: {
  r: BoardRelay
  terminals: BoardTerminal[]
  meta: Map<string, BoardTerminalMeta>
  applyLink: (link: BoardLink) => void
  onHighlight: (cardKey: string | null) => void
}): React.JSX.Element {
  const [open, setOpen] = useSavedState('relay.flowOpen', true)
  const [codeApp, setCodeApp] = useSavedState<CodeApp>('relay.codeApp', 'code')
  const [selected, setSelected] = useState<string | null>(null)
  const [goal, setGoal] = useState<string | null>(null)
  const [skip, setSkip] = useState<string[]>([])
  const close = useCallback(() => setSelected(null), [])
  const [wide, setWide] = useSavedState('relay.wide', false)
  const views = useRelayViews(r, terminals, meta)
  const pickedCard = selected ? r.nodes.find((n) => n.id === selected)?.cardKey : undefined
  useEffect(() => {
    onHighlight(pickedCard ?? null)
    return () => onHighlight(null)
  }, [pickedCard, onHighlight])
  const running = runningNodes(r)
  const stuck = stuckNodes(r, (key) => meta.get(key)?.status)
  const role = (id: string): string => r.nodes.find((n) => n.id === id)?.role ?? id
  const proposal = r.proposal
  const outdated = headOutdated(r, terminals)
  const note = r.done
    ? `완료: ${r.done}. 다음 목표는 ▶ 실행이나 헤드 터미널에서 시키면 됩니다`
    : proposal
      ? `헤드 제안: ${proposal.map((a) => role(a.node)).join(', ')}. 고칠 것은 고치고 맡겨 주세요`
      : running.length > 0
        ? `${running.map((n) => n.role).join(', ')} 진행 중${running.length > 1 ? '. 모두 끝나면 헤드에 한 번에 알립니다' : '. 끝나면 헤드에 알립니다'}`
        : '▶ 실행으로 목표를 주거나, 헤드 터미널에서 상의한 뒤 "시작해줘" 라고 하면 됩니다'
  const run = async (): Promise<void> => {
    if (goal?.trim() && (await tellHead(terminals, goal.trim()))) {
      setGoal(null)
    }
  }
  if (!open) {
    // Folded: one pill at the top right, so the board stays clear.
    return (
      <button
        type="button"
        data-board-card
        onPointerDown={(event) => event.stopPropagation()}
        onClick={() => setOpen(true)}
        className="absolute top-14 right-3 z-30 flex items-center gap-1.5 rounded-full border border-border bg-background/95 px-3 py-1 text-xs shadow hover:bg-muted"
        title={note}
      >
        <Workflow className="size-3.5 text-primary" />
        릴레이
        <span className="text-muted-foreground">
          {proposal
            ? '확인 대기'
            : running.length > 0
              ? `${running.length}개 진행 중`
              : r.done
                ? '완료'
                : '대기'}
        </span>
      </button>
    )
  }
  return (
    <div
      data-board-card
      onPointerDown={(event) => event.stopPropagation()}
      style={{ width: wide ? 'min(780px, 70%)' : 'min(460px, 46%)' }}
      className="absolute top-14 right-3 bottom-3 z-30 flex flex-col gap-1.5 overflow-hidden rounded-xl border border-border bg-background/95 px-3 py-2 shadow-lg backdrop-blur"
    >
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="font-semibold text-primary">릴레이</span>
        <span className="truncate text-muted-foreground" title={r.goal}>
          {r.goal ? `이번 목표: ${r.goal}` : '목표 없음'}
        </span>
        <span className="ml-auto" />
        {outdated && (
          <Button
            size="xs"
            variant="outline"
            onClick={() => void tellHead(terminals)}
            title="노드, 역할, 연결 관계가 바뀐 것을 헤드 터미널에 알립니다"
          >
            <Send className="size-3" />
            헤드에 알리기
          </Button>
        )}
        <Button size="xs" onClick={() => setGoal(goal === null ? '' : null)}>
          <Play className="size-3" />
          실행
        </Button>
        <select
          value=""
          onChange={(event) =>
            event.target.value &&
            setSelected(addNode(event.target.value as keyof typeof NODE_PRESETS))
          }
          className="h-6 rounded-md border border-border bg-transparent px-1 text-2xs text-muted-foreground"
          aria-label="노드 추가"
          title="새 노드는 터미널을 고르거나 새로 열어 연결합니다"
        >
          <option value="">+ 노드</option>
          <option value="empty">빈 노드</option>
          <option value="verifier">검증자 노드 (맥락 없이 결과만 검토)</option>
          <option value="observer">관찰 노드 (지침 규칙 정리 제안)</option>
        </select>
        <select
          value=""
          onChange={(event) => event.target.value && pinTool(event.target.value as OutsideTool)}
          className="h-6 rounded-md border border-border bg-transparent px-1 text-2xs text-muted-foreground"
          aria-label="툴 노드 추가"
          title="GitHub, Figma, Chrome, Linear 노드를 넣습니다. 담당 노드의 오른쪽 점을 끌어 이어 줍니다"
        >
          <option value="">+ 툴 노드</option>
          {TOOL_ORDER.filter((tool) => !r.pinnedTools?.includes(tool)).map((tool) => (
            <option key={tool} value={tool}>
              {TOOL_META[tool].label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => setWide(!wide)}
          title={wide ? '패널 좁게' : '패널 넓게'}
          className="rounded p-0.5 text-muted-foreground hover:bg-muted"
        >
          {wide ? <Minimize2 className="size-3" /> : <Maximize2 className="size-3" />}
        </button>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="flex items-center gap-0.5 rounded px-1 text-2xs text-muted-foreground hover:bg-muted"
        >
          <ChevronRight className="size-3" />
          접기
        </button>
        <button
          type="button"
          onClick={stopRelay}
          title="릴레이 끝내기(터미널과 연결선은 그대로 둡니다)"
          className="rounded p-0.5 text-muted-foreground hover:bg-muted"
        >
          <X className="size-3.5" />
        </button>
      </div>
      {goal !== null && (
        <div className="flex items-center gap-1.5">
          <input
            autoFocus
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !isImeOwnedKeyboardEvent(event)) {
                void run()
              } else if (event.key === 'Escape') {
                setGoal(null)
              }
            }}
            placeholder="이번에 할 일 (프로세스는 그대로, 헤드가 노드별로 나눠 제안합니다)"
            className="h-7 min-w-0 flex-1 rounded-md border border-border bg-transparent px-2 text-xs"
          />
          <Button size="xs" disabled={!goal.trim()} onClick={() => void run()}>
            헤드에 보내기
          </Button>
        </div>
      )}
      <RelayFlow
        relay={r}
        views={views}
        codeApp={codeApp}
        selected={selected}
        onSelect={setSelected}
      />
      {proposal && (
        <div className="flex max-h-[40%] shrink-0 flex-col gap-1 overflow-auto scrollbar-sleek rounded-lg border border-primary/40 p-2 text-xs">
          <span className="font-semibold">
            헤드가 제안한 이번 할 일{' '}
            <span className="font-normal text-muted-foreground">
              체크한 노드만, 고친 그대로 각 터미널에 들어갑니다
            </span>
          </span>
          {proposal.map((ask) => (
            <div key={ask.id} className="grid grid-cols-[18px_140px_1fr] items-start gap-2">
              <input
                type="checkbox"
                checked={!skip.includes(ask.id!)}
                onChange={(e) =>
                  setSkip(
                    e.target.checked ? skip.filter((id) => id !== ask.id) : [...skip, ask.id!]
                  )
                }
                className="mt-1"
              />
              <span className="truncate pt-0.5 font-medium">{role(ask.node)}</span>
              <textarea
                key={ask.id}
                defaultValue={ask.ask}
                onBlur={(e) => editProposal(ask.id!, e.target.value)}
                rows={2}
                className="resize-none rounded-md border border-border bg-transparent px-2 py-1 text-xs"
              />
            </div>
          ))}
          <div className="flex justify-end gap-1.5">
            <Button size="xs" variant="ghost" onClick={() => dropProposal(proposal)}>
              취소
            </Button>
            <Button
              size="xs"
              onClick={() => {
                const asks = proposal.filter((ask) => !skip.includes(ask.id!))
                setSkip([])
                void handOut(asks, terminals)
              }}
            >
              {proposal.length - skip.length > 1
                ? `${proposal.length - skip.length}개 동시에 맡기기`
                : '맡기기'}
            </Button>
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 text-2xs text-muted-foreground">
        <span className="min-w-0 flex-1 truncate" title={note}>
          {note}
        </span>
        <label
          className="flex items-center gap-1"
          title="받은편지함에 확인할 일이 이만큼 쌓이면 헤드가 다음 일을 바로 맡기지 않고 확인을 기다립니다"
        >
          리뷰 상한
          <select
            value={r.reviewLimit ?? 0}
            onChange={(e) => setRelay(() => ({ reviewLimit: Number(e.target.value) || undefined }))}
            className="h-5 rounded border border-border bg-transparent px-0.5 text-2xs"
          >
            {[0, 2, 3, 5].map((n) => (
              <option key={n} value={n}>
                {n === 0 ? '끔' : `${n}개`}
              </option>
            ))}
          </select>
        </label>
        {stuck.length > 0 && (
          <Button
            size="xs"
            variant="outline"
            onClick={() => void resendNodes(stuck, terminals)}
            title="앱을 다시 열었거나 지시가 들어가지 않아 멈춘 노드에 같은 일을 다시 보냅니다. 끝난 노드는 건너뜁니다"
          >
            멈춘 노드 다시 보내기 ({stuck.length})
          </Button>
        )}
        {running.length > 0 && (
          <Button
            size="xs"
            variant="ghost"
            onClick={() => finishRunning(terminals)}
            title="창 상태를 알 수 없을 때 직접 알립니다"
          >
            끝났으면 헤드에게 알리기
          </Button>
        )}
      </div>
      {selected && (
        <RelayPopover
          key={selected}
          relay={r}
          selected={selected}
          views={views}
          terminals={terminals}
          meta={meta}
          codeApp={codeApp}
          setCodeApp={setCodeApp}
          applyLink={applyLink}
          onClose={close}
        />
      )}
    </div>
  )
}
