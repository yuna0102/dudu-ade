import { Plus, RotateCcw, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAntigravityModels } from './antigravity-models'
import type { SlotAgent } from './board-templates'
import { MODEL_NAME, RELAY_ROSTER, type RelayMember } from './relay'

const AGENT_LABEL: Partial<Record<SlotAgent, string>> = {
  claude: 'Claude',
  codex: 'Codex',
  antigravity: 'Gemini'
}
const field = 'h-6 rounded border border-border bg-transparent px-1.5 text-2xs'

const newId = (list: readonly RelayMember[]): string => {
  let n = list.length + 1
  while (list.some((m) => m.id === `ai-${n}`)) {
    n += 1
  }
  return `ai-${n}`
}

/** The AI list the conductor may use: name, which agent runs it, its model, and what it is good at. Saved as it is typed. */
export function RosterEditor({
  roster,
  onChange
}: {
  roster: RelayMember[]
  onChange: (next: RelayMember[]) => void
}): React.JSX.Element {
  const agyModels = useAntigravityModels(true)
  const update = (index: number, patch: Partial<RelayMember>): void =>
    onChange(roster.map((m, at) => (at === index ? { ...m, ...patch } : m)))
  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-border p-2">
      <datalist id="dudu-ade-agy-models">
        {agyModels.map((entry) => (
          <option key={entry.id} value={entry.id}>
            {entry.label}
          </option>
        ))}
      </datalist>
      <div className="grid grid-cols-[1fr_88px_96px_2fr_24px] gap-1 text-2xs text-muted-foreground">
        <span>이름</span>
        <span>실행 AI</span>
        <span>모델</span>
        <span>강점 (지휘가 보고 고릅니다)</span>
        <span />
      </div>
      {roster.map((member, index) => (
        <div key={member.id} className="grid grid-cols-[1fr_88px_96px_2fr_24px] items-center gap-1">
          <input
            value={member.label ?? ''}
            placeholder={member.id}
            onChange={(e) => update(index, { label: e.target.value })}
            className={field}
            aria-label="이름"
          />
          <select
            value={member.agent}
            onChange={(e) => {
              const agent = e.target.value as SlotAgent
              update(index, { agent, model: agent === 'claude' ? member.model || 'sonnet' : '' })
            }}
            className={field}
            aria-label="실행 AI"
          >
            {Object.entries(AGENT_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <input
            value={member.model}
            list={member.agent === 'antigravity' ? 'dudu-ade-agy-models' : undefined}
            placeholder={
              member.agent === 'claude'
                ? 'opus'
                : member.agent === 'antigravity'
                  ? '기본 또는 pro, flash'
                  : '기본 모델'
            }
            onChange={(e) =>
              MODEL_NAME.test(e.target.value) && update(index, { model: e.target.value })
            }
            className={field}
            aria-label="모델"
            title="영문, 숫자, 점, 하이픈만 쓸 수 있습니다"
          />
          <input
            value={member.good}
            onChange={(e) => update(index, { good: e.target.value })}
            className={field}
            aria-label="강점"
          />
          <button
            type="button"
            onClick={() => onChange(roster.filter((_, at) => at !== index))}
            disabled={roster.length <= 1}
            className="flex justify-center rounded p-0.5 text-muted-foreground hover:bg-muted disabled:opacity-30"
            aria-label="이 AI 빼기"
          >
            <Trash2 className="size-3" />
          </button>
        </div>
      ))}
      <div className="flex gap-1.5">
        <Button
          size="xs"
          variant="ghost"
          onClick={() =>
            onChange([
              ...roster,
              { id: newId(roster), agent: 'claude', model: 'sonnet', good: '', label: '새 AI' }
            ])
          }
        >
          <Plus />
          AI 추가
        </Button>
        <Button
          size="xs"
          variant="ghost"
          className="ml-auto"
          onClick={() => onChange(RELAY_ROSTER)}
        >
          <RotateCcw />
          기본값으로
        </Button>
      </div>
    </div>
  )
}
