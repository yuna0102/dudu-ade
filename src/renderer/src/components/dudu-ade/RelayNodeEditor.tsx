import { useEffect, useState } from 'react'
import { ExternalLink, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { BoardTerminal } from './board-terminal-listing'
import { memberLabel, relayRoster, type BoardRelay } from './relay'
import {
  editConductor,
  editGoal,
  editProposal,
  editStep,
  removeProposal,
  removeStep,
  setNodeIcon
} from './relay-edit'
import { RELAY_ICONS } from './relay-icons'

const field = 'w-full rounded-md border border-border bg-transparent px-2 py-1 text-xs'

/** Edit one flow node: its icon, and per kind the goal, the conductor's model, or a step's model, role and ask. */
export function RelayNodeEditor({
  relay,
  nodeId,
  fallbackIcon,
  terminals,
  onOpen,
  onClose
}: {
  relay: BoardRelay
  nodeId: string
  fallbackIcon: string
  terminals: BoardTerminal[]
  onOpen: (tabId: string) => void
  onClose: () => void
}): React.JSX.Element | null {
  const step = relay.steps.find((s) => s.id === nodeId)
  const ask = relay.proposal?.find((a) => a.id === nodeId)
  const target = step ?? ask
  const [goal, setGoal] = useState(relay.goal)
  const [conductor, setConductor] = useState(relay.conductor)
  const [member, setMember] = useState(target?.member ?? '')
  const [role, setRole] = useState(target?.role ?? '')
  const [text, setText] = useState(target?.ask ?? '')
  // Reload the form when another node is picked.
  useEffect(() => {
    setGoal(relay.goal)
    setConductor(relay.conductor)
    setMember(target?.member ?? '')
    setRole(target?.role ?? '')
    setText(target?.ask ?? '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodeId])

  const icon = relay.icons?.[nodeId] ?? fallbackIcon
  const tabId = nodeId === 'conductor' ? relay.conductorTab : step?.tabId
  const apply = (): void => {
    if (nodeId === 'goal') {
      void editGoal(goal, terminals)
    } else if (nodeId === 'conductor') {
      void editConductor(conductor, terminals)
    } else if (step) {
      void editStep(step.id, { member, role, ask: text }, terminals)
    } else if (ask?.id) {
      editProposal(ask.id, { member, role: role.trim() || ask.role, ask: text.trim() || ask.ask })
    }
    onClose()
  }
  const remove = (): void => {
    if (step) {
      removeStep(step.id)
    } else if (ask?.id) {
      removeProposal(ask.id)
    }
    onClose()
  }
  const title =
    nodeId === 'goal'
      ? '목표'
      : nodeId === 'conductor'
        ? '지휘'
        : nodeId === 'done'
          ? '완료'
          : (target?.role ?? '')

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-primary/40 bg-background p-2 text-xs">
      <div className="flex items-center gap-2">
        <span className="font-semibold">{`${title} 편집`}</span>
        {step?.state === 'done' && (
          <span className="text-2xs text-muted-foreground">끝난 단계는 기록만 바뀝니다</span>
        )}
        <button
          type="button"
          onClick={onClose}
          className="ml-auto rounded p-0.5 text-muted-foreground hover:bg-muted"
          aria-label="닫기"
        >
          <X className="size-3.5" />
        </button>
      </div>
      <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="아이콘">
        {Object.entries(RELAY_ICONS).map(([name, Icon]) => (
          <button
            key={name}
            type="button"
            aria-label={name}
            onClick={() => setNodeIcon(nodeId, name)}
            className={cn(
              'rounded-md border border-border p-1 hover:bg-muted',
              icon === name && 'border-primary bg-primary/15'
            )}
          >
            <Icon className="size-3.5" />
          </button>
        ))}
      </div>
      {nodeId === 'goal' && (
        <textarea
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
          rows={2}
          className={field}
        />
      )}
      {nodeId === 'conductor' && (
        <select value={conductor} onChange={(e) => setConductor(e.target.value)} className={field}>
          {relayRoster()
            .filter((m) => m.agent === 'claude')
            .map(({ id }) => (
              <option key={id} value={id}>
                {memberLabel(id)}
              </option>
            ))}
        </select>
      )}
      {target && (
        <>
          <div className="flex gap-1.5">
            <select
              value={member}
              onChange={(e) => setMember(e.target.value)}
              className={cn(field, 'w-40')}
              aria-label="모델"
            >
              {relay.members.map((id) => (
                <option key={id} value={id}>
                  {memberLabel(id)}
                </option>
              ))}
            </select>
            <input
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="역할 이름"
              className={field}
              aria-label="역할 이름"
            />
          </div>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={3}
            placeholder="요청 내용"
            className={field}
            aria-label="요청 내용"
          />
        </>
      )}
      <div className="flex items-center gap-1.5">
        {tabId && (
          <Button size="xs" variant="ghost" onClick={() => onOpen(tabId)}>
            <ExternalLink />
            창으로 이동
          </Button>
        )}
        {target && (
          <Button
            size="xs"
            variant="ghost"
            onClick={remove}
            title="흐름에서 뺍니다. 열린 창은 그대로 둡니다"
          >
            <Trash2 />
            빼기
          </Button>
        )}
        {nodeId !== 'done' && (
          <Button size="xs" className="ml-auto" onClick={apply}>
            적용
          </Button>
        )}
      </div>
    </div>
  )
}
