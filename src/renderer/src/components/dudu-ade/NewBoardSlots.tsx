import { cn } from '@/lib/utils'
import { useAntigravityModels } from './antigravity-models'
import { CLAUDE_MODELS, SLOT_AGENT_LABEL, type SlotChoice } from './board-create'
import type { SlotAgent, TemplatePlan, TemplateWorktree } from './board-templates'
import type { LiveWindow } from './dudu-ade-store-types'

const MODES: { mode: SlotChoice['mode']; label: string }[] = [
  { mode: 'live', label: '기존 창' },
  { mode: 'new', label: '새 터미널' },
  { mode: 'empty', label: '비워 두기' }
]
const NO_SLOTS_NOTE =
  '이 템플릿에는 정해진 창 칸이 없습니다. 보드를 만든 뒤 "+ 추가"나 "보드에 없는 창 추가"로 원하는 창을 올립니다.'
const EMPTY_SLOT_NOTE =
  '자리만 표시해 둡니다. 나중에 "보드에 없는 창 추가"에서 창을 옮길 수 있습니다.'
const SELECT =
  'h-7 max-w-full min-w-0 rounded-md border border-border bg-background px-2 text-xs outline-none focus:border-ring'

/** One row per window place: pick an open window, open a new terminal, or leave the place empty. */
export function NewBoardSlots({
  plan,
  choices,
  onChange,
  live,
  boardsOf,
  worktrees,
  workspaceLabel = '작업 공간',
  newChoice,
  onRename
}: {
  plan: TemplatePlan
  choices: SlotChoice[]
  onChange: (index: number, choice: SlotChoice) => void
  live: readonly LiveWindow[]
  /** Names of the boards a window is already on. */
  boardsOf: (key: string) => string[]
  worktrees: readonly TemplateWorktree[]
  /** What the place to start in is called: a folder for documents, a repository and branch for code. */
  workspaceLabel?: string
  newChoice: (index: number) => SlotChoice
  /** Renames the place's role (for example 지휘 or 구현); the board and the relay use the new name. */
  onRename?: (index: number, role: string) => void
}): React.JSX.Element {
  const slots = plan.slots ?? []
  const agyModels = useAntigravityModels(slots.length > 0)
  if (slots.length === 0) {
    return (
      <div className="rounded-lg border border-border p-3 text-xs text-muted-foreground">
        {NO_SLOTS_NOTE}
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-2">
      {slots.map((slot, index) => {
        const choice = choices[index] ?? { mode: 'empty' }
        const picked = choice.mode === 'live' ? live.find((w) => w.key === choice.key) : undefined
        return (
          <div key={index} className="rounded-lg border border-border bg-muted/20 p-2.5">
            <div className="flex items-center justify-between">
              {onRename ? (
                <input
                  key={`${index}:${slot.role}`}
                  defaultValue={slot.role}
                  maxLength={20}
                  aria-label="역할 이름"
                  title="역할 이름을 바꿀 수 있습니다"
                  onBlur={(event) => {
                    const role = event.currentTarget.value.trim()
                    if (role && role !== slot.role) {
                      onRename(index, role)
                    }
                  }}
                  className="h-6 w-40 rounded-md border border-transparent bg-transparent px-1 text-xs font-semibold hover:border-border focus:border-ring"
                />
              ) : (
                <span className="text-xs font-semibold">{slot.role}</span>
              )}
              <span className="text-2xs text-muted-foreground">
                {plan.areas[slot.area]?.name ?? ''} 영역
              </span>
            </div>
            <div className="mt-2 flex gap-1">
              {MODES.map(({ mode, label }) => (
                <button
                  key={mode}
                  type="button"
                  disabled={mode === 'live' && live.length === 0}
                  onClick={() =>
                    onChange(
                      index,
                      mode === 'live'
                        ? { mode, key: live[0]?.key ?? '' }
                        : mode === 'new'
                          ? newChoice(index)
                          : { mode }
                    )
                  }
                  className={cn(
                    'rounded-md border px-2.5 py-1 text-2xs whitespace-nowrap disabled:opacity-40',
                    choice.mode === mode
                      ? 'border-primary bg-primary/10 text-foreground'
                      : 'border-border text-muted-foreground hover:text-foreground'
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            {choice.mode === 'live' ? (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <select
                  className={SELECT}
                  value={choice.key}
                  onChange={(event) => onChange(index, { mode: 'live', key: event.target.value })}
                  aria-label={`${slot.role} 창`}
                >
                  {live.map((window) => (
                    <option key={window.key} value={window.key}>
                      {window.name}
                    </option>
                  ))}
                </select>
                {picked?.model ? (
                  <span className="rounded-full bg-primary/15 px-2 py-0.5 text-2xs">
                    {picked.model}
                  </span>
                ) : null}
                <span className="text-2xs text-muted-foreground">
                  {boardsOf(choice.key).length > 0
                    ? `${boardsOf(choice.key).join(', ')}에도 계속 표시됩니다`
                    : '지금 어느 보드에도 없는 창입니다'}
                </span>
              </div>
            ) : null}
            {choice.mode === 'new' ? (
              <div className="mt-2 flex flex-col gap-1.5">
                <div className="flex flex-wrap gap-1.5">
                  <select
                    className={SELECT}
                    value={choice.agent}
                    aria-label="에이전트"
                    onChange={(event) => {
                      const agent = event.target.value as SlotAgent
                      onChange(index, {
                        ...choice,
                        agent,
                        model: agent === 'claude' ? CLAUDE_MODELS[0] : ''
                      })
                    }}
                  >
                    {Object.entries(SLOT_AGENT_LABEL).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                  {choice.agent === 'claude' ? (
                    <select
                      className={SELECT}
                      value={choice.model}
                      aria-label="모델"
                      onChange={(event) =>
                        onChange(index, { ...choice, model: event.target.value })
                      }
                    >
                      {CLAUDE_MODELS.map((model) => (
                        <option key={model} value={model}>
                          {model}
                        </option>
                      ))}
                    </select>
                  ) : choice.agent === 'antigravity' ? (
                    <select
                      className={cn(SELECT, 'max-w-44')}
                      value={choice.model}
                      aria-label="모델"
                      onChange={(event) =>
                        onChange(index, { ...choice, model: event.target.value })
                      }
                    >
                      <option value="">기본 모델</option>
                      {agyModels.map((model) => (
                        <option key={model.id} value={model.id}>
                          {model.label}
                        </option>
                      ))}
                    </select>
                  ) : null}
                  <span className="self-center text-2xs text-muted-foreground">
                    {workspaceLabel}
                  </span>
                  <select
                    className={cn(SELECT, 'max-w-56')}
                    value={choice.worktreeId}
                    aria-label={workspaceLabel}
                    title={workspaceLabel}
                    onChange={(event) =>
                      onChange(index, { ...choice, worktreeId: event.target.value })
                    }
                  >
                    {worktrees.map((worktree) => (
                      <option key={worktree.id} value={worktree.id}>
                        {worktree.label}
                      </option>
                    ))}
                  </select>
                </div>
                <textarea
                  value={choice.prompt}
                  onChange={(event) => onChange(index, { ...choice, prompt: event.target.value })}
                  rows={2}
                  maxLength={1000}
                  placeholder="시작 지시(선택). 창이 열리면 첫 입력으로 보냅니다"
                  className="w-full resize-none rounded-md border border-border bg-background p-2 text-2xs outline-none focus:border-ring"
                />
              </div>
            ) : null}
            {choice.mode === 'empty' ? (
              <p className="mt-2 text-2xs text-muted-foreground">{EMPTY_SLOT_NOTE}</p>
            ) : null}
          </div>
        )
      })}
    </div>
  )
}
