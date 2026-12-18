import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { ANTIGRAVITY_EFFORTS, agentOfModel, useAntigravityModels } from './antigravity-models'
import { paneKeyOf } from './board-agent-labels'
import { sendToCard } from './board-link-send'
import type { BoardTerminal } from './board-terminal-listing'
import { cardDisplayTitle } from './BoardTerminalCard'
import { useDuduAdeStore } from './dudu-ade-store'
import { memberLabel, relayRoster, type BoardRelay, type RelayNode } from './relay'
import { openNodeWindow } from './relay-actions'
import { bindNode, editNode, removeNode, setNodeIcon } from './relay-edit'
import { RELAY_ICONS } from './relay-icons'

const CLAUDE_MODELS = ['fable', 'opus', 'sonnet', 'haiku']
const NEW = '__new'
const field = 'h-7 w-full rounded-md border border-border bg-transparent px-2 text-xs'

/**
 * The less used half of a node's popover: which terminal it is (or a new one, with where it opens and on which AI),
 * the model, role, scope and icon, and taking the node out.
 */
export function RelayNodeSettings({
  relay,
  node,
  terminal,
  terminals
}: {
  relay: BoardRelay
  node: RelayNode
  terminal: BoardTerminal | undefined
  terminals: readonly BoardTerminal[]
}): React.JSX.Element {
  const names = useDuduAdeStore((s) => s.board.names)
  const models = useDuduAdeStore((s) => s.terminalModels)
  const roster = relayRoster()
  const places = [
    ...new Map(
      [{ worktreeId: relay.worktreeId, worktreePath: relay.worktreePath }, ...terminals].map(
        (t) => [t.worktreeId, t.worktreePath]
      )
    )
  ].filter(([id]) => id)
  const [picking, setPicking] = useState(!terminal && !node.pendingTab)
  const [place, setPlace] = useState(relay.worktreeId)
  const [member, setMember] = useState(node.member)
  const [name, setName] = useState(node.role)
  const info = terminal ? models[paneKeyOf(terminal)] : undefined
  const model = info?.model ?? null
  const known = Boolean(info?.model || info?.agent)
  const provider = known ? agentOfModel(info) : null
  const claude = provider === 'claude'
  const antigravity = provider === 'antigravity'
  const agyModels = useAntigravityModels(antigravity)
  const holder = (key: string): RelayNode | undefined =>
    relay.nodes.find((n) => n.cardKey === key && n.id !== node.id)

  return (
    <div className="flex flex-col gap-2 border-t border-border pt-2 text-xs">
      <label className="flex flex-col gap-1">
        <span className="text-2xs text-muted-foreground">연결된 터미널</span>
        <select
          value={picking ? NEW : (node.cardKey ?? NEW)}
          onChange={(event) => {
            const value = event.target.value
            setPicking(value === NEW)
            if (value !== NEW) {
              bindNode(node.id, value)
            }
          }}
          className={field}
        >
          <option value={NEW}>＋ 새 터미널 열기</option>
          {terminals.map((t) => (
            <option key={t.key} value={t.key}>
              {cardDisplayTitle(t, names)}
              {models[paneKeyOf(t)]?.model ? ` (${models[paneKeyOf(t)]?.model})` : ''}
              {holder(t.key) ? `, ${holder(t.key)!.role} 노드에 연결됨` : ''}
            </option>
          ))}
        </select>
      </label>
      {picking && (
        <div className="flex flex-col gap-1.5 rounded-lg border border-dashed border-border p-2">
          <label className="flex flex-col gap-1">
            <span className="text-2xs text-muted-foreground">열리는 위치 (작업 공간)</span>
            <select value={place} onChange={(e) => setPlace(e.target.value)} className={field}>
              {places.map(([id, path]) => (
                <option key={id} value={id}>
                  {path || id}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-2xs text-muted-foreground">모델 (연결된 AI 전부)</span>
            <select value={member} onChange={(e) => setMember(e.target.value)} className={field}>
              {roster.map((m) => (
                <option key={m.id} value={m.id}>
                  {memberLabel(m.id)} : {m.good}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-2xs text-muted-foreground">터미널 이름</span>
            <input value={name} onChange={(e) => setName(e.target.value)} className={field} />
          </label>
          <Button
            size="xs"
            onClick={() => {
              if (
                openNodeWindow(node.id, {
                  member,
                  worktreeId: place,
                  name: name.trim() || node.role
                })
              ) {
                setPicking(false)
              }
            }}
          >
            터미널 열고 연결
          </Button>
        </div>
      )}
      {terminal && (
        <label className="flex flex-col gap-1">
          <span className="text-2xs text-muted-foreground">
            모델{' '}
            {claude || antigravity
              ? '(바꾸면 터미널에 /model 이 들어갑니다)'
              : '(다른 AI 는 새 터미널을 열어 바꿉니다)'}
          </span>
          {claude ? (
            <select
              value={CLAUDE_MODELS.find((m) => model?.toLowerCase().includes(m)) ?? ''}
              onChange={(e) => void sendToCard(terminal, `/model ${e.target.value}`)}
              className={field}
            >
              {CLAUDE_MODELS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          ) : antigravity ? (
            <div className="flex flex-col gap-1.5">
              <select
                value={
                  agyModels.find(
                    (m) =>
                      model?.toLowerCase() === m.id.toLowerCase() ||
                      model?.toLowerCase() === m.label.toLowerCase()
                  )?.id ?? ''
                }
                onChange={(e) =>
                  e.target.value && void sendToCard(terminal, `/model ${e.target.value}`)
                }
                className={field}
              >
                <option value="">{model ? `현재: ${model}` : '모델 고르기'}</option>
                {agyModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-2xs text-muted-foreground">노력</span>
                {ANTIGRAVITY_EFFORTS.map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => void sendToCard(terminal, `/effort ${level}`)}
                    className={cn(
                      'rounded border border-border px-1.5 text-2xs hover:bg-muted',
                      info?.effort === level && 'border-primary text-primary'
                    )}
                  >
                    {level}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <span className="text-muted-foreground">{model ?? '확인 중'}</span>
          )}
        </label>
      )}
      <label className="flex flex-col gap-1">
        <span className="text-2xs text-muted-foreground">역할 이름</span>
        <input
          key={`role:${node.role}`}
          defaultValue={node.role}
          onBlur={(e) =>
            e.target.value.trim() && editNode(node.id, { role: e.target.value.trim() })
          }
          className={field}
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-2xs text-muted-foreground">
          맡는 범위 (헤드가 이걸 보고 일을 나눕니다)
        </span>
        <input
          key={`scope:${node.scope ?? ''}`}
          defaultValue={node.scope ?? ''}
          onBlur={(e) => editNode(node.id, { scope: e.target.value.trim() || undefined })}
          className={field}
        />
      </label>
      <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="아이콘">
        {Object.entries(RELAY_ICONS).map(([icon, Icon]) => (
          <button
            key={icon}
            type="button"
            aria-label={icon}
            onClick={() => setNodeIcon(node.id, icon)}
            className={cn(
              'rounded-md border border-border p-1 hover:bg-muted',
              relay.icons?.[node.id] === icon && 'border-primary bg-primary/15'
            )}
          >
            <Icon className="size-3.5" />
          </button>
        ))}
      </div>
      {!node.conductor && (
        <Button
          size="xs"
          variant="ghost"
          className="self-start"
          onClick={() => removeNode(node.id)}
        >
          노드 빼기 (터미널은 그대로)
        </Button>
      )}
    </div>
  )
}
