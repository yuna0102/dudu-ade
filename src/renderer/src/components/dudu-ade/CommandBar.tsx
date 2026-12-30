import { useEffect, useRef, useState } from 'react'
import { LoaderCircle, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import type { TaskPlan } from '../../../../shared/dudu-ade-task-plan'
import { useCommandBar } from './command-bar-store'
import { GlowComposer } from './GlowComposer'
import { TaskPlanEditor } from './TaskPlanEditor'
import { runTask } from './task-run'
import { useAttachments } from './use-attachments'
import { useTaskPlanner } from './use-task-planner'

const EXAMPLES = ['앱 소개 페이지 새로 만들어 줘', '로그인 오류 고쳐 줘', '경쟁 서비스 비교해 줘']

/** Cmd+N on any screen. */
export function useCommandBarKey(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (
        event.code === 'KeyN' &&
        (event.metaKey || event.ctrlKey) &&
        !(event.metaKey && event.ctrlKey) &&
        !event.shiftKey &&
        !event.altKey &&
        // Ctrl+N moves down a line in a Mac shell.
        (event.metaKey || !navigator.userAgent.includes('Mac'))
      ) {
        event.preventDefault()
        event.stopPropagation()
        const bar = useCommandBar.getState()
        if (bar.open) {
          bar.closeBar()
        } else {
          bar.openBar()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [])
}

function CommandBarBody(): React.JSX.Element {
  const { draft, files, closeBar } = useCommandBar()
  const planner = useTaskPlanner()
  const [text, setText] = useState(draft)
  const [task, setTask] = useState<string | null>(null)
  const [plan, setPlan] = useState<TaskPlan | null>(null)
  const [suggested, setSuggested] = useState<TaskPlan['place']>('new')
  const [thinking, setThinking] = useState(false)
  const [running, setRunning] = useState(false)
  const attachments = useAttachments(files)
  const touched = useRef(false)

  const suggest = (said: string): void => {
    touched.current = false
    setTask(said)
    setThinking(true)
    const quick = planner.plan(said, (better) => {
      setThinking(false)
      // What the user already changed by hand is not overwritten.
      if (better && !touched.current) {
        setPlan(better)
        setSuggested(better.place)
      }
    })
    setPlan(quick)
    setSuggested(quick.place)
  }
  const start = async (): Promise<void> => {
    if (!plan || !task || running) {
      return
    }
    planner.cancel()
    setThinking(false)
    setRunning(true)
    const result = await runTask({
      task: text.trim() || task,
      plan,
      files: attachments.files,
      terminal: planner.terminals.find((entry) => entry.key === plan.windowKey),
      workspace: planner.workspaces.find((entry) => entry.id === planner.workspaceId),
      neighbors: planner.neighbors
    })
    setRunning(false)
    if (result.ok) {
      toast.success(result.said)
      closeBar()
    } else {
      toast.error(result.error)
    }
  }
  const ready =
    plan !== null &&
    (plan.place === 'window'
      ? planner.windows.some((entry) => entry.key === plan.windowKey)
      : plan.folderName.trim() !== '' && plan.team.every((entry) => entry.role.trim()))
  return (
    <div className="flex flex-col gap-4">
      {plan ? null : (
        <DialogTitle className="text-center text-3xl font-semibold tracking-tight text-foreground">
          무엇을 할까요?
        </DialogTitle>
      )}
      {plan ? <DialogTitle className="sr-only">작업 맡기기</DialogTitle> : null}
      <DialogDescription className="sr-only">
        할 일을 적으면 맡길 터미널과 AI를 추천합니다
      </DialogDescription>
      <GlowComposer
        large
        autoFocus
        value={text}
        onChange={setText}
        onSubmit={suggest}
        attachments={attachments}
        label="할 일"
        placeholder="할 일을 적으면 맡길 곳을 추천합니다"
      />
      {plan ? (
        <div className="flex max-h-[62vh] flex-col rounded-2xl border border-border bg-popover shadow-floating">
          <div className="min-h-0 flex-1 overflow-y-auto scrollbar-sleek p-4">
            <TaskPlanEditor
              plan={plan}
              planner={planner}
              suggested={suggested}
              onChange={(patch) => {
                touched.current = true
                setPlan({ ...plan, ...patch })
              }}
            />
          </div>
          <div className="flex items-center gap-2 border-t border-border px-4 py-3">
            <span
              role="status"
              className="flex flex-1 items-center gap-1.5 text-2xs text-muted-foreground"
            >
              {thinking ? (
                <>
                  <LoaderCircle className="size-3.5 animate-spin" />
                  Claude 가 더 나은 방법을 찾고 있습니다. 바로 시작해도 됩니다
                </>
              ) : null}
            </span>
            <Button variant="ghost" onClick={closeBar}>
              취소
            </Button>
            <Button disabled={!ready || running} onClick={() => void start()}>
              <Sparkles />
              시작하기
            </Button>
          </div>
        </div>
      ) : attachments.files.length > 0 ? null : (
        <div className="flex flex-wrap justify-center gap-2">
          {EXAMPLES.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => {
                setText(example)
                suggest(example)
              }}
              className="rounded-full border border-border bg-card/80 px-3.5 py-1.5 text-xs text-muted-foreground hover:text-foreground"
            >
              {example}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** Give work from any screen: say what, get a suggestion of where and who, change it, start. */
export function CommandBar(): React.JSX.Element {
  const open = useCommandBar((s) => s.open)
  const closeBar = useCommandBar((s) => s.closeBar)
  return (
    <Dialog open={open} onOpenChange={(next) => !next && closeBar()}>
      <DialogContent
        showCloseButton={false}
        className="dark w-[min(760px,94vw)] border-0 bg-transparent p-1 shadow-none dark:shadow-none sm:max-w-[min(760px,94vw)]"
      >
        <CommandBarBody />
      </DialogContent>
    </Dialog>
  )
}
