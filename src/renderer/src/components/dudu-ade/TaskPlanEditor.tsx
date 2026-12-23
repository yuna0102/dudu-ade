import { FileText, FolderPlus, Plus, SquareTerminal, X, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { TaskPlace, TaskPlan, TaskRole } from '../../../../shared/dudu-ade-task-plan'
import { memberLabel, relayRoster } from './relay'
import type { TaskPlanner } from './use-task-planner'
import { WorktreeOptions } from './worktree-choices'

const FIELD =
  'h-8 min-w-0 rounded-md border border-border bg-background px-2 text-xs outline-none focus:border-ring'

const PLACES: { id: TaskPlace; label: string; hint: string; icon: LucideIcon }[] = [
  { id: 'window', label: '열린 터미널', hint: '하던 창에서 이어서 합니다', icon: SquareTerminal },
  { id: 'new', label: '새 터미널', hint: '새 창에서 따로 시작합니다', icon: Plus },
  { id: 'folder', label: '새 폴더', hint: '결과물을 모을 폴더도 만듭니다', icon: FolderPlus }
]

/** The suggested plan, every part of it editable in place. */
export function TaskPlanEditor({
  plan,
  planner,
  suggested,
  onChange
}: {
  plan: TaskPlan
  planner: TaskPlanner
  suggested: TaskPlace
  onChange: (patch: Partial<TaskPlan>) => void
}): React.JSX.Element {
  const roster = relayRoster()
  const setRole = (index: number, patch: Partial<TaskRole>): void =>
    onChange({
      team: plan.team.map((entry, at) => (at === index ? { ...entry, ...patch } : entry))
    })
  return (
    <div className="flex flex-col gap-5">
      <section aria-label="어디서 할까요">
        <h3 className="mb-2 text-xs font-semibold">어디서 할까요</h3>
        <div className="grid grid-cols-3 gap-2">
          {PLACES.map(({ id, label, hint, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={plan.place === id}
              disabled={id === 'window' && planner.windows.length === 0}
              onClick={() =>
                onChange({
                  place: id,
                  ...(id === 'window' && !plan.windowKey
                    ? { windowKey: planner.windows[0]?.key ?? null }
                    : {})
                })
              }
              className={cn(
                'flex flex-col gap-1 rounded-xl border px-3 py-2.5 text-left disabled:opacity-40',
                plan.place === id
                  ? 'border-primary bg-primary/12'
                  : 'border-border hover:bg-accent/60'
              )}
            >
              <span className="flex items-center gap-1.5 text-sm font-medium">
                <Icon className="size-4" />
                {label}
                {suggested === id ? (
                  <span className="ml-auto rounded-full bg-primary px-1.5 py-0.5 text-2xs text-primary-foreground">
                    추천
                  </span>
                ) : null}
              </span>
              <span className="text-2xs text-muted-foreground">
                {suggested === id ? plan.reason : hint}
              </span>
            </button>
          ))}
        </div>
        <div className="mt-2 flex gap-2">
          {plan.place === 'window' ? (
            <select
              aria-label="맡길 터미널"
              className={cn(FIELD, 'flex-1')}
              value={plan.windowKey ?? ''}
              onChange={(event) => onChange({ windowKey: event.target.value })}
            >
              {planner.windows.map((window) => (
                <option key={window.key} value={window.key}>
                  {window.name} ({window.folder})
                </option>
              ))}
            </select>
          ) : (
            <>
              <input
                aria-label={plan.place === 'folder' ? '폴더 이름' : '터미널 이름'}
                className={cn(FIELD, 'flex-1')}
                value={plan.folderName}
                onChange={(event) => onChange({ folderName: event.target.value })}
              />
              <select
                aria-label="작업 공간"
                title="작업 공간"
                className={cn(FIELD, 'max-w-[45%]')}
                value={planner.workspaceId}
                onChange={(event) => planner.setWorkspaceId(event.target.value)}
              >
                <WorktreeOptions choices={planner.workspaces} value={(choice) => choice.id} />
              </select>
            </>
          )}
        </div>
      </section>
      {plan.place === 'window' ? null : (
        <section aria-label="누가 할까요">
          <h3 className="mb-2 text-xs font-semibold">누가 할까요</h3>
          <ol className="flex flex-col gap-2">
            {plan.team.map((entry, index) => (
              <li key={index} className="rounded-xl border border-border bg-background/40 p-2">
                <div className="flex items-center gap-2">
                  <input
                    aria-label={`${index + 1}번째 역할`}
                    className={cn(FIELD, 'w-20 font-medium')}
                    value={entry.role}
                    onChange={(event) => setRole(index, { role: event.target.value })}
                  />
                  <select
                    aria-label={`${entry.role} AI`}
                    className={cn(FIELD, 'w-32')}
                    value={entry.member}
                    onChange={(event) =>
                      setRole(index, {
                        member: event.target.value,
                        why: roster.find((member) => member.id === event.target.value)?.good ?? ''
                      })
                    }
                  >
                    {roster.map((member) => (
                      <option key={member.id} value={member.id}>
                        {memberLabel(member.id)}
                      </option>
                    ))}
                  </select>
                  <input
                    aria-label={`${entry.role} 할 일`}
                    placeholder="할 일"
                    className={cn(FIELD, 'flex-1')}
                    value={entry.task}
                    onChange={(event) => setRole(index, { task: event.target.value })}
                  />
                  {plan.team.length > 1 ? (
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={`${entry.role} 빼기`}
                      title="빼기"
                      onClick={() => onChange({ team: plan.team.filter((_, at) => at !== index) })}
                    >
                      <X />
                    </Button>
                  ) : null}
                </div>
                {entry.why ? (
                  <p className="mt-1 px-1 text-2xs text-muted-foreground">{entry.why}</p>
                ) : null}
              </li>
            ))}
          </ol>
          <div className="mt-1.5 flex items-center gap-2">
            {plan.team.length < 4 ? (
              <Button
                variant="ghost"
                size="xs"
                onClick={() =>
                  onChange({
                    team: [
                      ...plan.team,
                      {
                        role: '검토',
                        member: plan.team.some((entry) => entry.member === 'codex')
                          ? 'gemini'
                          : 'codex',
                        task: '결과를 새 눈으로 확인하기',
                        why: ''
                      }
                    ]
                  })
                }
              >
                <Plus />
                담당 추가
              </Button>
            ) : null}
            {plan.team.length > 1 ? (
              <span className="text-2xs text-muted-foreground">
                지휘 터미널(Claude opus)이 순서대로 맡기고 결과를 모읍니다
              </span>
            ) : null}
          </div>
        </section>
      )}
      {planner.handoffs.length > 0 ? (
        <section aria-label="인계 문서">
          <h3 className="mb-2 text-xs font-semibold">
            {plan.handoff ? '이 인계 문서를 먼저 읽게 할까요' : '먼저 읽을 인계 문서'}
          </h3>
          <label className="flex items-center gap-2 text-xs">
            <FileText className="size-4 shrink-0 text-muted-foreground" />
            <select
              aria-label="인계 문서"
              className={cn(FIELD, 'flex-1')}
              value={plan.handoff ?? ''}
              onChange={(event) => onChange({ handoff: event.target.value || null })}
            >
              <option value="">읽지 않고 시작</option>
              {planner.handoffs.map((doc) => (
                <option key={doc.path} value={doc.path}>
                  {doc.name} ({doc.path.split('/').at(-2)})
                </option>
              ))}
            </select>
          </label>
        </section>
      ) : null}
    </div>
  )
}
