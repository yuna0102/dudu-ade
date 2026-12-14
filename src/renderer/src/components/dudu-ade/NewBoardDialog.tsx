import { toast } from 'sonner'
import { useMemo, useState } from 'react'
import { ArrowLeft, Loader2, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useAppStore } from '@/store'
import { layoutAiBoard } from './board-ai-layout'
import { launchAgentWindow } from './launch-agent-window'
import {
  createBoardWithWindows,
  defaultChoices,
  uniqueWindowName,
  usableChoices,
  type SlotChoice
} from './board-create'
import {
  BOARD_TEMPLATES,
  templatePlan,
  type BoardKind,
  type TemplatePlan,
  type TemplateSlot
} from './board-templates'
import { BoardTemplatePreview } from './BoardTemplatePreview'
import { useDuduAdeStore } from './dudu-ade-store'
import { NewBoardSlots } from './NewBoardSlots'
import { NewBoardRelayStep } from './NewBoardRelayStep'
import { TEMPLATE_RELAY } from './board-template-relay'
import { useWorktreeChoices } from './worktree-choices'

type Step = 'gallery' | 'describe' | 'windows' | 'relay'
type Draft = { kind: BoardKind; name: string; plan: TemplatePlan }

const EXAMPLE =
  '예: 기획 창이 기능 명세를 쓰면 개발 창이 구현하고, 다른 모델이 반론을 단 뒤 내가 승인하는 흐름. 명세 문서, 진행 칸반, 승인 체크리스트가 보이면 좋겠어요.'

/** Boards about code pick a branch checkout; every other board only needs a folder. */
const branchMode = (kind: BoardKind): boolean =>
  kind === 'code' || kind === 'compare' || kind === 'custom'

/** + 새 보드: pick a template (or describe one), fill its window places, then the board is made. */
export function NewBoardDialog({
  open,
  onOpenChange
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}): React.JSX.Element {
  const workspaces = useDuduAdeStore((s) => s.workspaces)
  const live = useDuduAdeStore((s) => s.liveWindows)
  const activeWorktreeId = useAppStore((s) => s.activeWorktreeId)
  const workspaceChoices = useWorktreeChoices()
  const worktrees = useMemo(
    () => workspaceChoices.map((choice) => ({ id: choice.id, label: choice.label })),
    [workspaceChoices]
  )
  // Work outside code needs only a folder: one entry per repository (its main checkout), named by the repository.
  const folders = useMemo(
    () =>
      workspaceChoices
        .filter((choice, index, all) => all.findIndex((c) => c.repo === choice.repo) === index)
        .map((choice) => ({ id: choice.id, label: choice.repo })),
    [workspaceChoices]
  )
  const activeRepo = workspaceChoices.find((choice) => choice.id === activeWorktreeId)?.repo
  const defaultWorktree = activeWorktreeId ?? worktrees[0]?.id ?? ''
  const defaultFolder =
    workspaceChoices.find((choice) => choice.repo === activeRepo)?.id ?? folders[0]?.id ?? ''
  const previews = useMemo(
    () => BOARD_TEMPLATES.map((template) => templatePlan(template.kind, worktrees)),
    [worktrees]
  )
  const [step, setStep] = useState<Step>('gallery')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [choices, setChoices] = useState<SlotChoice[]>([])
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)
  const [withRelay, setWithRelay] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const close = (): void => {
    onOpenChange(false)
    setStep('gallery')
    setDraft(null)
    setError(null)
  }
  const choose = (next: Draft): void => {
    setDraft(next)
    setWithRelay(true)
    setChoices(
      defaultChoices(
        next.plan.slots ?? [],
        live,
        branchMode(next.kind) ? defaultWorktree : defaultFolder
      )
    )
    setStep('windows')
  }
  const pickTemplate = (index: number): void => {
    const template = BOARD_TEMPLATES[index]
    const count = workspaces.boards.filter(
      (board) => (board.kind ?? 'free') === template.kind
    ).length
    choose({
      kind: template.kind,
      name: count ? `${template.label} ${count + 1}` : template.label,
      plan: previews[index]
    })
  }
  const describe = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    const answer = await window.api.shell
      .duduAdeDesignBoard?.(description)
      .catch(() => undefined)
      .finally(() => setBusy(false))
    const laid = answer?.plan ? layoutAiBoard(answer.plan) : null
    if (!laid) {
      setError(
        answer?.error ?? '레이아웃을 만들지 못했습니다. 설명을 조금 더 구체적으로 적어 주세요.'
      )
      return
    }
    choose({ kind: 'custom', name: laid.name, plan: laid.plan })
  }
  const hasRelay = !!draft && !!TEMPLATE_RELAY[draft.kind]
  const editSlot = (index: number, patch: Partial<TemplateSlot>): void =>
    setDraft((current) =>
      current
        ? {
            ...current,
            plan: {
              ...current.plan,
              slots: (current.plan.slots ?? []).map((slot, at) =>
                // The key stays, so the relay's lines still find a renamed place.
                at === index ? { ...slot, key: slot.key ?? slot.role, ...patch } : slot
              )
            }
          }
        : current
    )
  const boardsOf = (key: string): string[] =>
    workspaces.boards.filter((board) => key in board.cards).map((board) => board.name)

  const create = (): void => {
    if (!draft) {
      return
    }
    const taken = new Set(live.map((window) => window.name))
    const launch = (
      slot: TemplateSlot,
      choice: Extract<SlotChoice, { mode: 'new' }>
    ): string | null => {
      const name = uniqueWindowName(slot.role, taken)
      taken.add(name)
      return launchAgentWindow({
        agent: choice.agent,
        model: choice.model,
        worktreeId: choice.worktreeId,
        name,
        prompt: choice.prompt
      })
    }
    const usable = usableChoices(choices, new Set(live.map((window) => window.key)))
    const failed = createBoardWithWindows({
      name: draft.name.trim() || draft.name,
      kind: draft.kind,
      worktrees,
      plan: draft.plan,
      choices: usable,
      launch,
      withRelay: hasRelay && withRelay
    })
    if (failed > 0) {
      toast(
        `새 터미널 ${failed}개를 열지 못했습니다. 보드에서 "보드에 없는 창 추가"로 다시 넣어 주세요.`
      )
    }
    close()
  }

  const filled = draft
    ? choices.map((choice, index) =>
        choice.mode === 'live'
          ? (live.find((window) => window.key === choice.key)?.name ?? null)
          : choice.mode === 'new'
            ? `${draft.plan.slots?.[index]?.role ?? ''} (새 창)`
            : null
      )
    : []

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : !busy && close())}>
      <DialogContent className="flex max-h-[88vh] w-[min(1080px,94vw)] flex-col gap-3 overflow-hidden sm:max-w-[min(1080px,94vw)]">
        <DialogHeader>
          <DialogTitle>
            {step === 'windows' && draft
              ? `${draft.name} 보드에 넣을 창과 역할`
              : step === 'relay' && draft
                ? `${draft.name} 보드의 기본 릴레이`
                : '새 보드'}
          </DialogTitle>
          <DialogDescription>
            {step === 'gallery'
              ? '업무에 맞는 템플릿을 고릅니다. 다음 단계에서 보드에 넣을 창을 정합니다.'
              : step === 'describe'
                ? '하고 싶은 업무 흐름과 형식을 적으면 영역, 카드, 창 칸을 알아서 배치합니다.'
                : step === 'relay'
                  ? '창 자리가 그대로 릴레이 노드가 됩니다. 역할 이름과 맡는 범위를 고치거나 릴레이 없이 만들 수 있습니다.'
                  : '칸마다 열려 있는 창을 고르거나 새 터미널을 엽니다. 역할 이름을 눌러 바꿀 수 있고, 데스크 창(APP_dev, QA 등)은 맞는 자리에 먼저 추천됩니다.'}
          </DialogDescription>
        </DialogHeader>
        {step !== 'gallery' && step !== 'describe' && (
          <ol className="flex items-center gap-2 text-2xs text-muted-foreground">
            {['템플릿', '창과 역할', ...(hasRelay ? ['기본 릴레이'] : [])].map((label, index) => {
              const at = step === 'windows' ? 1 : 2
              return (
                <li key={label} className={index === at ? 'font-semibold text-primary' : ''}>
                  {index + 1}. {label}
                  {index < (hasRelay ? 2 : 1) && (
                    <span className="ml-2 text-muted-foreground">›</span>
                  )}
                </li>
              )
            })}
          </ol>
        )}

        {step === 'gallery' ? (
          <div className="min-h-0 overflow-y-auto scrollbar-sleek pr-1">
            <button
              type="button"
              onClick={() => setStep('describe')}
              className="mb-3 flex w-full items-center gap-3 rounded-lg border border-dashed border-primary bg-primary/10 p-3 text-left hover:bg-primary/15"
            >
              <span className="grid size-8 place-items-center rounded-md bg-primary text-primary-foreground">
                <Sparkles className="size-4" />
              </span>
              <span>
                <span className="block text-sm font-medium">설명으로 맞춤 보드 만들기</span>
                <span className="block text-xs text-muted-foreground">
                  업무 흐름을 적으면 영역, 카드, 창 칸을 알아서 배치합니다
                </span>
              </span>
            </button>
            <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 lg:grid-cols-4">
              {BOARD_TEMPLATES.map((template, index) => {
                const slotCount = previews[index].slots?.length ?? 0
                return (
                  <button
                    key={template.kind}
                    type="button"
                    onClick={() => pickTemplate(index)}
                    className="flex flex-col rounded-lg border border-border bg-muted/20 p-2 text-left transition-colors hover:border-primary hover:bg-primary/5"
                  >
                    <BoardTemplatePreview
                      plan={previews[index]}
                      className="aspect-[16/10] w-full rounded-md bg-background"
                    />
                    <span className="mt-2 text-xs font-medium">{template.label}</span>
                    <span className="mt-0.5 min-h-8 text-2xs leading-snug text-muted-foreground">
                      {template.description}
                    </span>
                    <span className="mt-1 text-2xs text-primary">
                      {slotCount ? `창 칸 ${slotCount}개` : '창은 나중에 추가'}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        ) : null}

        {step === 'describe' ? (
          <>
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder={EXAMPLE}
              rows={6}
              maxLength={2000}
              disabled={busy}
              className="w-full resize-none rounded-md border border-border bg-background p-3 text-sm outline-none focus:border-ring"
            />
            {error ? <p className="text-xs text-destructive">{error}</p> : null}
          </>
        ) : null}

        {step === 'windows' && draft ? (
          <div className="flex min-h-0 gap-4 overflow-hidden">
            <div className="flex w-72 shrink-0 flex-col gap-2">
              <BoardTemplatePreview
                plan={draft.plan}
                filled={filled}
                showLabels
                className="aspect-[16/10] w-full rounded-lg border border-border bg-background"
              />
              <label className="text-2xs text-muted-foreground" htmlFor="new-board-name">
                보드 이름
              </label>
              <input
                id="new-board-name"
                value={draft.name}
                maxLength={40}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                className="h-8 rounded-md border border-border bg-background px-2 text-sm outline-none focus:border-ring"
              />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto scrollbar-sleek pr-1">
              <NewBoardSlots
                plan={draft.plan}
                choices={choices}
                onChange={(index, choice) =>
                  setChoices((current) => current.map((c, i) => (i === index ? choice : c)))
                }
                live={live}
                boardsOf={boardsOf}
                worktrees={branchMode(draft.kind) ? worktrees : folders}
                workspaceLabel={
                  branchMode(draft.kind) ? '작업 공간 (저장소 / 브랜치)' : '작업 폴더'
                }
                onRename={(index, role) => editSlot(index, { role })}
                newChoice={(index) =>
                  defaultChoices(
                    [draft.plan.slots![index]],
                    [],
                    branchMode(draft.kind) ? defaultWorktree : defaultFolder
                  )[0]
                }
              />
            </div>
          </div>
        ) : null}

        {step === 'relay' && draft ? (
          <NewBoardRelayStep
            kind={draft.kind}
            plan={draft.plan}
            choices={choices}
            live={live}
            withRelay={withRelay}
            onWithRelay={setWithRelay}
            onRename={(index, role) => editSlot(index, { role })}
            onScope={(index, scope) => editSlot(index, { scope: scope || undefined })}
          />
        ) : null}

        {step !== 'gallery' ? (
          <DialogFooter className="sm:justify-between">
            <Button
              variant="ghost"
              onClick={() => setStep(step === 'relay' ? 'windows' : 'gallery')}
              disabled={busy}
            >
              <ArrowLeft />
              {step === 'relay' ? '이전: 창과 역할' : '템플릿 다시 고르기'}
            </Button>
            {step === 'describe' ? (
              <Button onClick={() => void describe()} disabled={busy || !description.trim()}>
                {busy ? <Loader2 className="animate-spin" /> : <Sparkles />}
                {busy ? '만드는 중(30초 안팎)' : '레이아웃 제안 받기'}
              </Button>
            ) : (
              <Button
                onClick={() => (step === 'windows' && hasRelay ? setStep('relay') : create())}
                disabled={!draft?.name.trim()}
              >
                {step === 'windows' && hasRelay ? '다음: 기본 릴레이 확인' : '보드 만들기'}
              </Button>
            )}
          </DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
