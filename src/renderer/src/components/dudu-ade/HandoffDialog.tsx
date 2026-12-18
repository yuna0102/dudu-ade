import { useEffect, useMemo, useState } from 'react'
import { useSavedState } from './use-saved-state'
import { Forward } from 'lucide-react'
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
import { SLOT_AGENT_LABEL, uniqueWindowName } from './board-create'
import type { BoardTerminal } from './board-terminal-listing'
import type { SlotAgent } from './board-templates'
import { cardDisplayTitle } from './BoardTerminalCard'
import { useDuduAdeStore } from './dudu-ade-store'
import { HANDOFF_PRESETS, handoffText, presetOf, type HandoffTask } from './handoff'
import { sendHandoff } from './handoff-actions'
import { ANTIGRAVITY_EFFORTS, agentOfModel, useAntigravityModels } from './antigravity-models'

const AGENTS: SlotAgent[] = ['claude', 'codex', 'antigravity']
const AGENT_LABEL: Record<SlotAgent, string> = {
  ...SLOT_AGENT_LABEL,
  antigravity: 'Gemini (Antigravity)'
}

/** Hand one window's work to another AI: pick the stage, the receiver (open window or a new one), check the text, send. */
export function HandoffDialog({ terminals }: { terminals: BoardTerminal[] }): React.JSX.Element {
  const fromKey = useDuduAdeStore((s) => s.handoffFrom)
  const setFrom = useDuduAdeStore((s) => s.setHandoffFrom)
  const names = useDuduAdeStore((s) => s.board.names)
  const models = useDuduAdeStore((s) => s.terminalModels)
  const activity = useDuduAdeStore((s) => s.agentActivity)
  const from = terminals.find((terminal) => terminal.key === fromKey)
  const fromName = from ? cardDisplayTitle(from, names) : ''
  const others = useMemo(
    () => terminals.filter((terminal) => terminal.key !== fromKey),
    [terminals, fromKey]
  )
  const [task, setTask] = useSavedState<HandoffTask>('handoff.task', 'review')
  const [mode, setMode] = useSavedState<'new' | 'window'>('handoff.mode', 'new')
  const [agent, setAgent] = useSavedState<SlotAgent>('handoff.agent', presetOf('review').agent)
  const [model, setModel] = useSavedState('handoff.model', presetOf('review').model)
  const [effort, setEffort] = useSavedState<string>('handoff.effort', presetOf('review').effort)
  const [toKey, setToKey] = useState('')
  const [applyPreset, setApplyPreset] = useSavedState('handoff.applyPreset', true)
  const [reply, setReply] = useSavedState('handoff.reply', true)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const agyModels = useAntigravityModels(!!from)

  const preset = presetOf(task)
  const to = others.find((terminal) => terminal.key === toKey) ?? others[0]
  const newName = uniqueWindowName(
    preset.role,
    new Set(terminals.map((terminal) => cardDisplayTitle(terminal, names)))
  )
  const toName = mode === 'window' && to ? cardDisplayTitle(to, names) : newName
  const toInfo = to ? models[paneKeyOf(to)] : undefined
  const toKnown = Boolean(toInfo?.model || toInfo?.agent)
  const toAgent = toKnown ? agentOfModel(toInfo) : null
  const toCanSwitch = toAgent === 'claude' || toAgent === 'antigravity'
  const windowSwitchModel = toAgent === preset.agent ? preset.model : ''

  // The text is redrawn when the stage or receiver changes; edits after that are kept until then.
  useEffect(() => {
    if (from) {
      setText(
        handoffText({
          fromName,
          toName,
          task,
          activity: activity.filter((entry) => entry.paneKey === paneKeyOf(from))
        })
      )
    }
    // Activity polls every few seconds; redrawing on it would wipe the user's edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromKey, task, toName])

  const pickTask = (next: HandoffTask): void => {
    const chosen = presetOf(next)
    setTask(next)
    setAgent(chosen.agent)
    setModel(chosen.model)
    setEffort(chosen.effort)
  }
  const send = async (): Promise<void> => {
    if (!from) {
      return
    }
    setBusy(true)
    const ok = await sendHandoff({
      from,
      fromName,
      task,
      text,
      reply,
      target:
        mode === 'window' && to
          ? {
              kind: 'window',
              terminal: to,
              name: toName,
              applyPreset: applyPreset && toCanSwitch,
              model: windowSwitchModel,
              effort: preset.effort
            }
          : {
              kind: 'new',
              agent,
              model: agent === 'claude' || agent === 'antigravity' ? model : '',
              effort: agent === 'claude' || agent === 'antigravity' ? effort : undefined,
              name: toName,
              worktreeId: from.worktreeId
            }
    }).finally(() => setBusy(false))
    if (ok) {
      setFrom(null)
    }
  }

  return (
    <Dialog open={!!from} onOpenChange={(open) => !open && !busy && setFrom(null)}>
      <DialogContent className="flex max-h-[88vh] w-[min(760px,94vw)] flex-col gap-3 overflow-auto scrollbar-sleek sm:max-w-[min(760px,94vw)]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Forward className="size-4 text-primary" />
            {`${fromName} 의 일 넘기기`}
          </DialogTitle>
          <DialogDescription>
            단계를 고르면 맞는 AI 와 모델이 정해집니다. 넘길 내용은 최근 작업으로 채워 두었으니
            확인하고 보내 주세요.
          </DialogDescription>
        </DialogHeader>

        <div className="text-2xs font-medium text-muted-foreground">맡길 일</div>
        <div className="grid grid-cols-5 gap-1.5">
          {HANDOFF_PRESETS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => pickTask(entry.id)}
              className={cn(
                'rounded-lg border border-border p-2 text-left text-xs hover:bg-muted/50',
                task === entry.id && 'border-primary bg-primary/10'
              )}
            >
              <div className="font-medium">{entry.label}</div>
              <div className="mt-0.5 text-2xs text-muted-foreground">
                {`${entry.agent === 'claude' ? entry.model : AGENT_LABEL[entry.agent]}, ${entry.effort}`}
              </div>
            </button>
          ))}
        </div>
        <div className="text-2xs text-muted-foreground">{preset.detail}</div>

        <div className="text-2xs font-medium text-muted-foreground">받는 곳</div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setMode('new')}
            className={cn(
              'rounded-lg border border-border p-2.5 text-left text-xs',
              mode === 'new' && 'border-primary bg-primary/10'
            )}
          >
            <div className="font-medium">새 AI 창</div>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <select
                className="h-6 rounded border border-border bg-background px-1 text-xs"
                value={agent}
                onChange={(event) => {
                  const next = event.target.value as SlotAgent
                  setAgent(next)
                  setModel(next === 'claude' ? 'opus' : '')
                }}
                onClick={(event) => event.stopPropagation()}
                aria-label="AI"
              >
                {AGENTS.map((entry) => (
                  <option key={entry} value={entry}>
                    {AGENT_LABEL[entry]}
                  </option>
                ))}
              </select>
              {agent === 'claude' ? (
                <select
                  className="h-6 rounded border border-border bg-background px-1 text-xs"
                  value={model}
                  onChange={(event) => setModel(event.target.value)}
                  onClick={(event) => event.stopPropagation()}
                  aria-label="모델"
                >
                  {['fable', 'opus', 'sonnet', 'haiku'].map((entry) => (
                    <option key={entry} value={entry}>
                      {entry}
                    </option>
                  ))}
                </select>
              ) : agent === 'antigravity' ? (
                <select
                  className="h-6 max-w-44 rounded border border-border bg-background px-1 text-xs"
                  value={model}
                  onChange={(event) => setModel(event.target.value)}
                  onClick={(event) => event.stopPropagation()}
                  aria-label="모델"
                >
                  <option value="">기본 모델</option>
                  {agyModels.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.label}
                    </option>
                  ))}
                </select>
              ) : null}
              {agent === 'claude' || agent === 'antigravity' ? (
                <select
                  className="h-6 rounded border border-border bg-background px-1 text-xs"
                  value={effort}
                  onChange={(event) => setEffort(event.target.value)}
                  onClick={(event) => event.stopPropagation()}
                  aria-label="노력 수준"
                >
                  {(agent === 'antigravity'
                    ? ANTIGRAVITY_EFFORTS
                    : (['low', 'medium', 'high', 'xhigh'] as const)
                  ).map((level) => (
                    <option key={level} value={level}>
                      {level}
                    </option>
                  ))}
                </select>
              ) : null}
            </div>
            <div className="mt-1 text-2xs text-muted-foreground">
              {`보내는 창과 같은 작업 공간, 옆자리에 "${newName}" 창으로 열림`}
            </div>
          </button>
          <button
            type="button"
            disabled={others.length === 0}
            onClick={() => setMode('window')}
            className={cn(
              'rounded-lg border border-border p-2.5 text-left text-xs disabled:opacity-50',
              mode === 'window' && 'border-primary bg-primary/10'
            )}
          >
            <div className="font-medium">열려 있는 창</div>
            <select
              className="mt-1.5 h-6 w-full rounded border border-border bg-background px-1 text-xs"
              value={to?.key ?? ''}
              onChange={(event) => {
                setToKey(event.target.value)
                setMode('window')
              }}
              onClick={(event) => event.stopPropagation()}
              aria-label="받을 창"
            >
              {others.map((terminal) => (
                <option key={terminal.key} value={terminal.key}>
                  {`${cardDisplayTitle(terminal, names)}${models[paneKeyOf(terminal)]?.model ? ` (${models[paneKeyOf(terminal)]?.model})` : ''}`}
                </option>
              ))}
            </select>
            <label className="mt-1.5 flex items-center gap-1.5 text-2xs text-muted-foreground">
              <input
                type="checkbox"
                checked={applyPreset && toCanSwitch}
                disabled={!toCanSwitch}
                onChange={(event) => setApplyPreset(event.target.checked)}
              />
              {toCanSwitch
                ? `보내기 전에 ${windowSwitchModel ? `${windowSwitchModel}, ` : ''}${preset.effort} 로 바꾸기`
                : '이 창은 모델을 바꿀 수 없어 그대로 보냅니다'}
            </label>
          </button>
        </div>

        <div className="text-2xs font-medium text-muted-foreground">넘길 내용</div>
        <textarea
          className="h-40 w-full resize-none rounded-lg border border-border bg-background p-2 font-mono text-xs"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <label className="flex items-center gap-1.5 text-xs">
          <input
            type="checkbox"
            checked={reply}
            onChange={(event) => setReply(event.target.checked)}
          />
          {`끝나면 결과를 ${fromName} 에 돌려주게 하기`}
        </label>

        <DialogFooter>
          <Button
            variant="link"
            className="mr-auto px-0 text-xs"
            disabled={busy}
            onClick={() => {
              setFrom(null)
              useDuduAdeStore.getState().setRelayFrom(fromKey)
            }}
          >
            여러 단계를 이어서 맡기려면 릴레이로
          </Button>
          <Button variant="ghost" onClick={() => setFrom(null)} disabled={busy}>
            취소
          </Button>
          <Button onClick={() => void send()} disabled={busy || !text.trim()}>
            <Forward />
            보내기
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
