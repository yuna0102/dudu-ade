import { useEffect, useState } from 'react'
import { useSavedState } from './use-saved-state'
import { ChevronDown, ChevronUp, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { BoardTerminal } from './board-terminal-listing'
import { useDuduAdeStore } from './dudu-ade-store'
import { memberLabel, runningSteps } from './relay'
import { finishRunning, runSteps, stopRelay } from './relay-actions'
import { paneKeyOf } from './board-agent-labels'
import { DEFAULT_ICON } from './relay-flow-layout'
import { RelayFlow } from './RelayFlow'
import { RelayNodeEditor } from './RelayNodeEditor'
import { RelayProgress } from './RelayProgress'
import { RelayToolDetail } from './RelayToolDetail'
import type { AgentToolUse } from '../../../../shared/dudu-ade-code-board'
import type { BoardTerminalMeta } from './use-board-terminals'
import { useRelayWatch } from './use-relay-watch'

/** The relay over the board: a line of what happens now, the flow of who does what, and proposals to approve. */
export function RelayBar({
  terminals,
  meta
}: {
  terminals: BoardTerminal[]
  meta: Map<string, BoardTerminalMeta>
}): React.JSX.Element | null {
  useRelayWatch(terminals, meta)
  const relay = useDuduAdeStore((s) => s.board.relay)
  const focusCard = useDuduAdeStore((s) => s.focusCard)
  const [open, setOpen] = useSavedState('relay.flowOpen', true)
  const [override, setOverride] = useState<Record<number, string>>({})
  const [selected, setSelected] = useState<string | null>(null)
  const activity = useDuduAdeStore((s) => s.agentActivity)
  const [now, setNow] = useState(() => Date.now())
  // "n초 전" in the progress panel moves on while a node is open.
  useEffect(() => {
    if (!selected) {
      return
    }
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 5_000)
    return () => clearInterval(timer)
  }, [selected])
  if (!relay) {
    return null
  }
  const running = runningSteps(relay)
  const proposal = relay.proposal
  const note = relay.done
    ? `완료: ${relay.done}`
    : proposal
      ? `지휘 제안: ${proposal.map((ask) => `${ask.role}(${memberLabel(ask.member)})`).join(', ')}. ${proposal[0].reason ?? ''}`
      : running.length > 0
        ? `${running.map((step) => `${step.role}(${memberLabel(step.member)})`).join(', ')} 진행 중${running.length > 1 ? '. 모두 끝나면 지휘에게 한 번에 알립니다' : '. 끝나면 지휘에게 알립니다'}`
        : '지휘가 다음 담당을 정하는 중입니다'
  const openTab = (tabId: string): void => {
    const key = terminals.find((terminal) => terminal.tabId === tabId)?.key
    if (key) {
      focusCard(key)
    }
  }

  function renderSelected(): React.JSX.Element | null {
    if (!relay || !selected) {
      return null
    }
    if (selected.startsWith('tool:')) {
      return (
        <RelayToolDetail
          tool={selected.slice('tool:'.length) as AgentToolUse['tool']}
          repoPath={relay.worktreePath}
          terminals={terminals}
          now={now}
        />
      )
    }
    if (selected.startsWith('sub:')) {
      const sub = activity.find(
        (entry) => `sub:${entry.paneKey}:${entry.subagent?.id}` === selected
      )
      return sub ? <RelayProgress title="서브에이전트" entries={[sub]} now={now} /> : null
    }
    const step = relay.steps.find((s) => s.id === selected)
    const tabId = selected === 'conductor' ? relay.conductorTab : step?.tabId
    const terminal = terminals.find((t) => tabId && t.tabId === tabId)
    const kind =
      selected === 'goal' || selected === 'conductor' || selected === 'done'
        ? selected
        : step
          ? 'step'
          : 'proposal'
    return (
      <div className={terminal ? 'grid grid-cols-2 gap-2' : ''}>
        {terminal && (
          <RelayProgress
            title={step?.role ?? '지휘'}
            status={meta.get(terminal.key)?.status}
            entries={activity.filter((entry) => entry.paneKey === paneKeyOf(terminal))}
            now={now}
          />
        )}
        <RelayNodeEditor
          relay={relay}
          nodeId={selected}
          fallbackIcon={DEFAULT_ICON[kind]}
          terminals={terminals}
          onOpen={openTab}
          onClose={() => setSelected(null)}
        />
      </div>
    )
  }

  return (
    <div
      data-board-card
      onPointerDown={(event) => event.stopPropagation()}
      className="absolute top-14 left-1/2 z-30 flex max-w-[min(1080px,94%)] -translate-x-1/2 flex-col gap-1.5 rounded-xl border border-border bg-background/95 px-3 py-2 shadow-lg backdrop-blur"
    >
      <div className="flex items-center gap-2 text-xs">
        <span className="font-semibold text-primary">릴레이</span>
        <span className="truncate text-muted-foreground" title={relay.goal}>
          {relay.goal}
        </span>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="ml-auto flex items-center gap-0.5 rounded px-1 text-2xs text-muted-foreground hover:bg-muted"
        >
          {open ? <ChevronUp className="size-3" /> : <ChevronDown className="size-3" />}
          {open ? '흐름 접기' : '흐름 보기'}
        </button>
        <button
          type="button"
          onClick={stopRelay}
          title="릴레이 끝내기(열린 창은 그대로 둡니다)"
          className="rounded p-0.5 text-muted-foreground hover:bg-muted"
        >
          <X className="size-3.5" />
        </button>
      </div>
      {open && (
        <RelayFlow relay={relay} terminals={terminals} selected={selected} onSelect={setSelected} />
      )}
      {open && selected && renderSelected()}
      <div className="flex flex-wrap items-center gap-2 text-2xs text-muted-foreground">
        <span className="min-w-0 flex-1 truncate" title={note}>
          {note}
        </span>
        {proposal?.map((ask, index) => (
          <select
            key={`${index}-${ask.role}`}
            value={override[index] ?? ask.member}
            onChange={(event) => setOverride({ ...override, [index]: event.target.value })}
            className="h-6 rounded-md border border-border bg-transparent px-1 text-2xs"
            title={`${ask.role}: 다른 AI 에게 맡기려면 바꿔 주세요`}
          >
            {relay.members.map((id) => (
              <option key={id} value={id}>
                {`${ask.role}: ${memberLabel(id)}`}
              </option>
            ))}
          </select>
        ))}
        {proposal && (
          <Button
            size="xs"
            onClick={() => {
              const asks = proposal.map((ask, index) => {
                const member = override[index] ?? ask.member
                // A different AI means a new window, not the earlier one.
                return { ...ask, member, reuse: member === ask.member ? ask.reuse : undefined }
              })
              setOverride({})
              void runSteps(asks, terminals)
            }}
          >
            {proposal.length > 1 ? `${proposal.length}개 동시에 맡기기` : '맡기기'}
          </Button>
        )}
        {running.length > 0 && (
          <Button
            size="xs"
            variant="ghost"
            onClick={() => finishRunning(terminals)}
            title="창 상태를 알 수 없을 때 직접 알립니다"
          >
            끝났으면 지휘에게 알리기
          </Button>
        )}
      </div>
    </div>
  )
}
