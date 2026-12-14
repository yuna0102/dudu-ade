import { useState } from 'react'
import { Workflow } from 'lucide-react'
import { toast } from 'sonner'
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
import type { TerminalAgentModel } from '../../../../shared/dudu-ade-terminal-models'
import { agentOfModel } from './antigravity-models'
import { paneKeyOf } from './board-agent-labels'
import { newBoardId } from './board-layout-state'
import type { BoardTerminal } from './board-terminal-listing'
import { cardDisplayTitle } from './BoardTerminalCard'
import { useDuduAdeStore } from './dudu-ade-store'
import { relayRoster, saveRelayRoster, type BoardRelay, type RelayMember } from './relay'
import { tellHead } from './relay-actions'
import { RosterEditor } from './RosterEditor'
import { useSavedState } from './use-saved-state'

/** The roster entry a window's detected agent/model matches, so a node reopened later starts on the same AI. */
function memberFor(info: TerminalAgentModel | undefined, roster: readonly RelayMember[]): string {
  const name = (info?.model ?? '').toLowerCase()
  const agent = agentOfModel(info)
  return (
    roster.find((m) => m.agent === agent && m.model && name.includes(m.model.toLowerCase()))?.id ??
    roster.find((m) => m.agent === agent)?.id ??
    'opus'
  )
}

/**
 * Makes the board's process: which terminal is the head and which terminals are its nodes, each with a role. The
 * head is told the process at once; goals come later from ▶ run or from talking to the head.
 */
export function RelayDialog({ terminals }: { terminals: BoardTerminal[] }): React.JSX.Element {
  const fromKey = useDuduAdeStore((s) => s.relayFrom)
  const setFrom = useDuduAdeStore((s) => s.setRelayFrom)
  const names = useDuduAdeStore((s) => s.board.names)
  const hasRelay = useDuduAdeStore((s) => !!s.board.relay)
  const activity = useDuduAdeStore((s) => s.agentActivity)
  const models = useDuduAdeStore((s) => s.terminalModels)
  const infoOf = (t: BoardTerminal): TerminalAgentModel | undefined => models[paneKeyOf(t)]
  const modelOf = (t: BoardTerminal): string | null | undefined => infoOf(t)?.model
  // '' opens the dialog from the add menu; prefer a Claude or Antigravity window before falling back to the first one.
  const headCandidate =
    terminals.find((t) => {
      const info = infoOf(t)
      return Boolean(info?.model || info?.agent) && agentOfModel(info) === 'claude'
    }) ??
    terminals.find((t) => {
      const info = infoOf(t)
      return Boolean(info?.model || info?.agent) && agentOfModel(info) === 'antigravity'
    })
  const open = fromKey !== null
  const [headKey, setHeadKey] = useState<string | null>(null)
  const head =
    terminals.find((t) => t.key === (headKey ?? fromKey)) ?? headCandidate ?? terminals[0]
  const [left, setLeft] = useState<string[]>([])
  const [roles, setRoles] = useState<Record<string, string>>({})
  const [roster, setRoster] = useState<RelayMember[]>(relayRoster)
  const [editing, setEditing] = useState(false)
  const [confirmEach, setConfirmEach] = useSavedState('relay.confirmEach', false)
  const workers = terminals.filter((t) => t.key !== head?.key)
  const picked = workers.filter((t) => !left.includes(t.key))
  const close = (): void => {
    setFrom(null)
    setHeadKey(null)
  }

  const create = (): void => {
    if (!head) {
      return
    }
    const where = activity.find((entry) => entry.paneKey === paneKeyOf(head) && !entry.subagent)
    const nodeOf = (t: BoardTerminal, conductor: boolean) => ({
      id: `n${newBoardId()
        .replace(/[^A-Za-z0-9]/g, '')
        .slice(0, 6)}`,
      role: conductor ? '지휘' : roles[t.key]?.trim() || cardDisplayTitle(t, names),
      cardKey: t.key,
      member: memberFor(infoOf(t), roster),
      conductor: conductor || undefined
    })
    const headNode = nodeOf(head, true)
    const nodes = [headNode, ...picked.map((t) => nodeOf(t, false))]
    const relay: BoardRelay = {
      id: newBoardId()
        .replace(/[^A-Za-z0-9]/g, '')
        .slice(0, 10),
      goal: '',
      worktreeId: head.worktreeId,
      worktreePath: head.worktreePath,
      where: where ? `${where.repoName}, ${where.branch}` : head.worktreePath || '확인 필요',
      nodes,
      edges: nodes.slice(1).map((n): [string, string] => [headNode.id, n.id]),
      confirmEach,
      planMtime: 0,
      batch: 0
    }
    useDuduAdeStore.getState().updateBoard(() => ({ relay }))
    void window.api.shell.duduAdeExcludeRelayDir?.(relay.worktreePath).then((ok) => {
      if (!ok) {
        toast('.dudu-relay 를 git 제외에 넣지 못했습니다. 커밋할 때 빼 주세요')
      }
    })
    void tellHead(terminals)
    close()
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className="flex max-h-[88vh] w-[min(620px,94vw)] flex-col gap-3 overflow-auto scrollbar-sleek sm:max-w-[min(620px,94vw)]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Workflow className="size-4 text-primary" />
            릴레이 만들기
          </DialogTitle>
          <DialogDescription>
            보드의 터미널을 노드로 묶습니다. 헤드 터미널이 목표를 나눠 각 노드의 터미널에 맡기고,
            결과를 읽고 다음을 정합니다. 노드와 연결 관계는 만든 뒤에도 흐름에서 고칠 수 있습니다.
          </DialogDescription>
        </DialogHeader>

        <label className="flex items-center gap-2 text-xs">
          <span className="w-20 shrink-0 text-muted-foreground">헤드 터미널</span>
          <select
            value={head?.key ?? ''}
            onChange={(event) => setHeadKey(event.target.value)}
            className="h-7 min-w-0 flex-1 rounded-md border border-border bg-transparent px-1.5 text-xs"
          >
            {terminals.map((t) => (
              <option key={t.key} value={t.key}>
                {cardDisplayTitle(t, names)}
                {modelOf(t) ? ` (${modelOf(t)})` : ''}
              </option>
            ))}
          </select>
        </label>

        <div className="text-2xs font-medium text-muted-foreground">노드로 넣을 터미널과 역할</div>
        {workers.length === 0 && (
          <p className="text-2xs text-muted-foreground">
            다른 터미널이 없습니다. 만든 뒤 흐름의 + 노드에서 새 터미널을 열 수 있습니다.
          </p>
        )}
        <div className="flex flex-col gap-1">
          {workers.map((t) => (
            <label
              key={t.key}
              className={cn(
                'flex items-center gap-2 rounded-lg border border-border px-2 py-1.5 text-xs',
                left.includes(t.key) && 'opacity-50'
              )}
            >
              <input
                type="checkbox"
                checked={!left.includes(t.key)}
                onChange={() =>
                  setLeft(left.includes(t.key) ? left.filter((k) => k !== t.key) : [...left, t.key])
                }
              />
              <span className="w-40 shrink-0 truncate">
                {cardDisplayTitle(t, names)}
                <span className="text-muted-foreground">{modelOf(t) ? ` ${modelOf(t)}` : ''}</span>
              </span>
              <input
                value={roles[t.key] ?? ''}
                onChange={(event) => setRoles({ ...roles, [t.key]: event.target.value })}
                placeholder={`역할 (비우면 ${cardDisplayTitle(t, names)})`}
                className="h-6 min-w-0 flex-1 rounded border border-border bg-transparent px-1.5"
              />
            </label>
          ))}
        </div>

        <div className="flex items-center text-2xs font-medium text-muted-foreground">
          새 터미널을 열 때 고를 수 있는 AI
          <button
            type="button"
            onClick={() => setEditing(!editing)}
            className="ml-auto rounded px-1.5 py-0.5 text-primary hover:bg-muted"
          >
            {editing ? '편집 닫기' : 'AI 목록과 강점 편집'}
          </button>
        </div>
        {editing && (
          <RosterEditor
            roster={roster}
            onChange={(next) => {
              setRoster(next)
              saveRelayRoster(next)
            }}
          />
        )}

        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={confirmEach}
            onChange={() => setConfirmEach(!confirmEach)}
          />
          노드에 맡기기 전에 매번 확인
        </label>
        <p className="text-2xs text-muted-foreground">
          끄면 설계 확정, 위험한 변경, 최종 승인 전처럼 헤드가 판단이 필요하다고 표시한 때만
          멈춥니다.
          {hasRelay && ' 지금 릴레이는 이 프로세스로 바뀝니다(터미널은 그대로).'}
        </p>

        <DialogFooter>
          <Button variant="ghost" onClick={close}>
            취소
          </Button>
          <Button onClick={create} disabled={!head}>
            만들고 헤드에 알리기
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
