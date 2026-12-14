import { useState } from 'react'
import { useSavedState } from './use-saved-state'
import { Workflow } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { paneKeyOf } from './board-agent-labels'
import { newBoardId } from './board-layout-state'
import type { BoardTerminal } from './board-terminal-listing'
import { cardDisplayTitle } from './BoardTerminalCard'
import { useDuduAdeStore } from './dudu-ade-store'
import {
  memberLabel,
  relayRoster,
  saveRelayRoster,
  type BoardRelay,
  type RelayMember
} from './relay'
import { startRelay } from './relay-actions'
import { RosterEditor } from './RosterEditor'

/** Start a relay from a card: the goal, which AI conducts, which AIs it may hand work to, and when to ask the user. */
export function RelayDialog({ terminals }: { terminals: BoardTerminal[] }): React.JSX.Element {
  const fromKey = useDuduAdeStore((s) => s.relayFrom)
  const setFrom = useDuduAdeStore((s) => s.setRelayFrom)
  const names = useDuduAdeStore((s) => s.board.names)
  const running = useDuduAdeStore((s) => !!s.board.relay && !s.board.relay.done)
  const activity = useDuduAdeStore((s) => s.agentActivity)
  const from = terminals.find((terminal) => terminal.key === fromKey)
  const [goal, setGoal] = useState('')
  const [roster, setRoster] = useState<RelayMember[]>(relayRoster)
  const [editing, setEditing] = useState(false)
  const [savedConductor, setConductor] = useSavedState('relay.conductor', 'fable')
  // Unchecked AIs are remembered, so an AI added to the list starts checked.
  const [excluded, setExcluded] = useSavedState<string[]>('relay.excluded', [])
  const members = roster.map((m) => m.id).filter((id) => !excluded.includes(id))
  const conductors = roster.filter((m) => m.agent === 'claude')
  const conductor = conductors.some((m) => m.id === savedConductor)
    ? savedConductor
    : (conductors[0]?.id ?? savedConductor)
  const changeRoster = (next: RelayMember[]): void => {
    setRoster(next)
    saveRelayRoster(next)
  }
  const [confirmEach, setConfirmEach] = useSavedState('relay.confirmEach', false)

  const start = (): void => {
    if (!from || !goal.trim() || members.length === 0) {
      return
    }
    const where = activity.find((entry) => entry.paneKey === paneKeyOf(from) && !entry.subagent)
    const relay: BoardRelay = {
      id: newBoardId()
        .replace(/[^A-Za-z0-9]/g, '')
        .slice(0, 10),
      goal: goal.trim(),
      worktreeId: from.worktreeId,
      worktreePath: from.worktreePath,
      fromKey: from.key,
      where: where ? `${where.repoName}, ${where.branch}` : from.worktreePath || '확인 필요',
      conductor,
      members,
      confirmEach,
      steps: [],
      planMtime: 0
    }
    if (startRelay(relay)) {
      setGoal('')
      setFrom(null)
    }
  }
  const toggle = (id: string): void =>
    setExcluded(excluded.includes(id) ? excluded.filter((m) => m !== id) : [...excluded, id])

  return (
    <Dialog open={!!from} onOpenChange={(open) => !open && setFrom(null)}>
      <DialogContent className="flex max-h-[88vh] w-[min(620px,94vw)] flex-col gap-3 overflow-auto scrollbar-sleek sm:max-w-[min(620px,94vw)]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Workflow className="size-4 text-primary" />
            릴레이 시작
          </DialogTitle>
          <DialogDescription>
            {`${from ? cardDisplayTitle(from, names) : ''} 의 작업 공간에 지휘 창을 엽니다. 지휘가 과업을 나눠 아래 AI 중 맞는 담당에게 차례로 맡기고, 결과를 읽고 다음 담당을 정합니다.`}
          </DialogDescription>
        </DialogHeader>

        <textarea
          value={goal}
          onChange={(event) => setGoal(event.target.value)}
          placeholder="무엇을 만들지 적어 주세요. 예: 설정 화면에 알림 끄기 추가, 테스트까지"
          rows={3}
          autoFocus
          className="w-full resize-y rounded-md border border-border bg-transparent p-2 text-sm"
        />

        <div className="text-2xs font-medium text-muted-foreground">지휘</div>
        <div className="flex gap-1.5">
          {conductors.map(({ id }) => (
            <button
              key={id}
              type="button"
              onClick={() => setConductor(id)}
              className={cn(
                'rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-muted/50',
                conductor === id && 'border-primary bg-primary/10'
              )}
            >
              {memberLabel(id)}
            </button>
          ))}
        </div>

        <div className="flex items-center text-2xs font-medium text-muted-foreground">
          지휘가 맡길 수 있는 AI
          <button
            type="button"
            onClick={() => setEditing(!editing)}
            className="ml-auto rounded px-1.5 py-0.5 text-primary hover:bg-muted"
          >
            {editing ? '편집 닫기' : 'AI 목록과 강점 편집'}
          </button>
        </div>
        {editing && <RosterEditor roster={roster} onChange={changeRoster} />}
        <div className="grid grid-cols-2 gap-1.5">
          {roster.map((member) => (
            <label
              key={member.id}
              className={cn(
                'flex cursor-pointer items-start gap-2 rounded-lg border border-border p-2 text-xs',
                !members.includes(member.id) && 'opacity-50'
              )}
            >
              <input
                type="checkbox"
                checked={members.includes(member.id)}
                onChange={() => toggle(member.id)}
              />
              <div>
                <div className="font-medium">{memberLabel(member.id)}</div>
                <div className="text-2xs text-muted-foreground">{member.good}</div>
              </div>
            </label>
          ))}
        </div>

        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={confirmEach}
            onChange={() => setConfirmEach(!confirmEach)}
          />
          담당에게 맡기기 전에 매번 확인
        </label>
        <p className="text-2xs text-muted-foreground">
          끄면 설계 확정, 위험한 변경, 최종 승인 전처럼 지휘가 판단이 필요하다고 표시한 때만
          멈춥니다. 진행 상황은 보드 위 릴레이 막대에 나옵니다.
          {running && ' 진행 중인 릴레이는 이 릴레이로 바뀝니다(열린 창은 그대로).'}
        </p>

        <DialogFooter>
          <Button variant="ghost" onClick={() => setFrom(null)}>
            취소
          </Button>
          <Button onClick={start} disabled={!goal.trim() || members.length === 0}>
            릴레이 시작
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
