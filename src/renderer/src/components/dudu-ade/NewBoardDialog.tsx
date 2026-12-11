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
import { newAgentLaunchRequestId } from '@/lib/agent-launch-request-id'
import { launchAgentInNewTab } from '@/lib/launch-agent-in-new-tab'
import { useAppStore } from '@/store'
import { layoutAiBoard } from './board-ai-layout'
import {
  createBoardWithWindows,
  defaultChoices,
  uniqueWindowName,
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

type Step = 'gallery' | 'describe' | 'windows'
type Draft = { kind: BoardKind; name: string; plan: TemplatePlan }

const EXAMPLE =
  '예: 기획 창이 기능 명세를 쓰면 개발 창이 구현하고, 다른 모델이 반론을 단 뒤 내가 승인하는 흐름. 명세 문서, 진행 칸반, 승인 체크리스트가 보이면 좋겠어요.'

const shellQuote = (value: string): string => `'${value.replace(/'/g, `'\\''`)}'`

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
  const worktreesByRepo = useAppStore((s) => s.worktreesByRepo)
  const activeWorktreeId = useAppStore((s) => s.activeWorktreeId)
  const worktrees = useMemo(
    () =>
      Object.values(worktreesByRepo)
        .flat()
        .map((worktree) => ({ id: worktree.id, label: worktree.displayName })),
    [worktreesByRepo]
  )
  const defaultWorktree = activeWorktreeId ?? worktrees[0]?.id ?? ''
  const previews = useMemo(
    () => BOARD_TEMPLATES.map((template) => templatePlan(template.kind, worktrees)),
    [worktrees]
  )
  const [step, setStep] = useState<Step>('gallery')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [choices, setChoices] = useState<SlotChoice[]>([])
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const close = (): void => {
    onOpenChange(false)
    setStep('gallery')
    setDraft(null)
    setError(null)
  }
  const choose = (next: Draft): void => {
    setDraft(next)
    setChoices(defaultChoices(next.plan.slots ?? [], live, defaultWorktree))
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
    const answer = await window.api.shell.duduAdeDesignBoard?.(description)
    setBusy(false)
    const laid = answer?.plan ? layoutAiBoard(answer.plan) : null
    if (!laid) {
      setError(
        answer?.error ?? '레이아웃을 만들지 못했습니다. 설명을 조금 더 구체적으로 적어 주세요.'
      )
      return
    }
    choose({ kind: 'custom', name: laid.name, plan: laid.plan })
  }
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
      const flags =
        choice.agent === 'claude'
          ? [`-n ${shellQuote(name)}`, choice.model ? `--model ${choice.model}` : ''].join(' ')
          : ''
      const result = launchAgentInNewTab({
        requestId: newAgentLaunchRequestId(),
        agent: choice.agent,
        worktreeId: choice.worktreeId,
        prompt: choice.prompt.trim() || undefined,
        agentArgs: flags.trim() || null,
        promptDelivery: 'submit-after-ready',
        activate: false
      })
      const tabId = result?.surface.kind === 'local-terminal' ? result.surface.tabId : null
      if (tabId) {
        useAppStore.getState().setTabCustomTitle(tabId, name)
      }
      return tabId
    }
    createBoardWithWindows({
      name: draft.name.trim() || draft.name,
      kind: draft.kind,
      worktrees,
      plan: draft.plan,
      choices,
      launch
    })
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
      <DialogContent className="flex max-h-[85vh] max-w-4xl flex-col gap-3 overflow-hidden">
        <DialogHeader>
          <DialogTitle>
            {step === 'windows' && draft ? `${draft.name} 보드에 넣을 창` : '새 보드'}
          </DialogTitle>
          <DialogDescription>
            {step === 'gallery'
              ? '업무에 맞는 템플릿을 고릅니다. 다음 단계에서 보드에 넣을 창을 정합니다.'
              : step === 'describe'
                ? '하고 싶은 업무 흐름과 형식을 적으면 영역, 카드, 창 칸을 알아서 배치합니다.'
                : '칸마다 열려 있는 창을 고르거나 새 터미널을 엽니다.'}
          </DialogDescription>
        </DialogHeader>

        {step === 'gallery' ? (
          <div className="min-h-0 overflow-y-auto pr-1">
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
            <div className="min-h-0 flex-1 overflow-y-auto pr-1">
              <NewBoardSlots
                plan={draft.plan}
                choices={choices}
                onChange={(index, choice) =>
                  setChoices((current) => current.map((c, i) => (i === index ? choice : c)))
                }
                live={live}
                boardsOf={boardsOf}
                worktrees={worktrees}
                newChoice={(index) =>
                  defaultChoices([draft.plan.slots![index]], [], defaultWorktree)[0]
                }
              />
            </div>
          </div>
        ) : null}

        {step !== 'gallery' ? (
          <DialogFooter className="sm:justify-between">
            <Button variant="ghost" onClick={() => setStep('gallery')} disabled={busy}>
              <ArrowLeft />
              템플릿 다시 고르기
            </Button>
            {step === 'describe' ? (
              <Button onClick={() => void describe()} disabled={busy || !description.trim()}>
                {busy ? <Loader2 className="animate-spin" /> : <Sparkles />}
                {busy ? '만드는 중(30초 안팎)' : '레이아웃 제안 받기'}
              </Button>
            ) : (
              <Button onClick={create} disabled={!draft?.name.trim()}>
                보드 만들기
              </Button>
            )}
          </DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
