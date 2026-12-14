import { Crown } from 'lucide-react'
import type { SlotChoice } from './board-create'
import { TEMPLATE_RELAY } from './board-template-relay'
import type { BoardKind, TemplatePlan } from './board-templates'
import type { LiveWindow } from './dudu-ade-store-types'

const field = 'h-7 w-full rounded-md border border-border bg-transparent px-2 text-xs'

/**
 * The last step of a new board: the default relay its window places make. Each place is a node; the user can rename
 * roles, change what each takes on, or skip the relay. Lines come from the template and can be edited later.
 */
export function NewBoardRelayStep({
  kind,
  plan,
  choices,
  live,
  withRelay,
  onWithRelay,
  onRename,
  onScope
}: {
  kind: BoardKind
  plan: TemplatePlan
  choices: readonly SlotChoice[]
  live: readonly LiveWindow[]
  withRelay: boolean
  onWithRelay: (on: boolean) => void
  onRename: (index: number, role: string) => void
  onScope: (index: number, scope: string) => void
}): React.JSX.Element | null {
  const spec = TEMPLATE_RELAY[kind]
  const slots = plan.slots ?? []
  if (!spec) {
    return null
  }
  const roleOf = (key: string): string => slots.find((s) => (s.key ?? s.role) === key)?.role ?? key
  const windowOf = (index: number): string => {
    const choice = choices[index]
    return choice?.mode === 'live'
      ? `${live.find((w) => w.key === choice.key)?.name ?? '열린 창'} 사용`
      : choice?.mode === 'new'
        ? '새 터미널'
        : '터미널 없음(나중에 연결)'
  }
  return (
    <div className="flex min-h-0 flex-col gap-3 overflow-y-auto scrollbar-sleek pr-1 text-xs">
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={withRelay}
          onChange={(e) => onWithRelay(e.target.checked)}
        />
        <span className="font-medium">이 보드에 기본 릴레이 만들기</span>
        <span className="text-muted-foreground">
          지휘 터미널이 목표를 나눠 각 노드 터미널에 맡깁니다
        </span>
      </label>
      <div
        className={
          withRelay ? 'flex flex-col gap-2' : 'pointer-events-none flex flex-col gap-2 opacity-40'
        }
      >
        {slots.map((slot, index) => (
          <div
            key={index}
            className="grid grid-cols-[150px_1fr_140px] items-center gap-2 rounded-lg border border-border p-2"
          >
            <span className="flex items-center gap-1">
              {(slot.key ?? slot.role) === '헤드' && (
                <Crown className="size-3.5 shrink-0 text-primary" />
              )}
              <input
                key={`${index}:${slot.role}`}
                defaultValue={slot.role}
                maxLength={20}
                aria-label="역할 이름"
                onBlur={(e) =>
                  e.target.value.trim() &&
                  e.target.value.trim() !== slot.role &&
                  onRename(index, e.target.value.trim())
                }
                className={field}
              />
            </span>
            <input
              key={`${index}:scope:${slot.scope ?? ''}`}
              defaultValue={slot.scope ?? ''}
              placeholder={
                (slot.key ?? slot.role) === '헤드'
                  ? '목표를 나눠 노드에 맡김'
                  : '이 노드가 맡는 범위'
              }
              aria-label="맡는 범위"
              onBlur={(e) => onScope(index, e.target.value.trim())}
              className={field}
            />
            <span className="truncate text-2xs text-muted-foreground">{windowOf(index)}</span>
          </div>
        ))}
        <div className="rounded-lg bg-muted/40 p-2 text-2xs text-muted-foreground">
          <span className="font-medium text-foreground">기본 연결</span>{' '}
          {spec.edges.map(([a, b]) => `${roleOf(a)} → ${roleOf(b)}`).join(', ')}
          <br />
          만든 뒤 릴레이 패널에서 노드, 연결 관계, 선 색과 모양을 바꿀 수 있습니다.
        </div>
      </div>
    </div>
  )
}
