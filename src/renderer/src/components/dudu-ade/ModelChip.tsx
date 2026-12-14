import { ChevronDown, Forward, Workflow } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import type { TerminalAgentModel } from '../../../../shared/dudu-ade-terminal-models'
import { providerOf } from './AgentControls'
import { ModelBadge } from './BoardAgentBadges'
import { afterMenuCloses } from './after-menu'
import { sendToCard } from './board-link-send'
import type { BoardTerminal } from './board-terminal-listing'
import { useDuduAdeStore } from './dudu-ade-store'

const MODELS: { name: string; hint: string }[] = [
  { name: 'fable', hint: '설계, 태스크 분해' },
  { name: 'opus', hint: '구현, 최종 승인' },
  { name: 'sonnet', hint: '일반 수정' },
  { name: 'haiku', hint: '단순 반복, 빠른 답' }
]
const EFFORTS = ['low', 'medium', 'high', 'xhigh'] as const

/**
 * The model a window runs on, always in its header. A Claude Code window switches model and effort in place;
 * for any window the menu leads to handing the work to another AI.
 */
export function ModelChip({
  terminal,
  model
}: {
  terminal: BoardTerminal
  model: TerminalAgentModel | undefined
}): React.JSX.Element {
  // Slash commands only go to a window known to run Claude Code; a plain shell would run them as commands.
  const claude = !!model?.model && providerOf(model.model) === 'claude'
  const send = (command: string): void => {
    void sendToCard(terminal, command)
  }
  const current = model?.model?.toLowerCase() ?? ''
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          onPointerDown={(event) => event.stopPropagation()}
          className="inline-flex shrink-0 items-center gap-0.5 rounded hover:bg-muted/60"
          aria-label="모델 바꾸기와 넘기기"
          title="모델 바꾸기와 넘기기"
        >
          {model?.model ? (
            <ModelBadge model={model} />
          ) : (
            <span className="px-1 text-3xs text-muted-foreground">모델</span>
          )}
          <ChevronDown className="size-3 text-muted-foreground" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuLabel className="text-2xs font-normal text-muted-foreground">
          이 창에서 바로 바꾸기
        </DropdownMenuLabel>
        {claude ? (
          <>
            {MODELS.map((entry) => (
              <DropdownMenuItem key={entry.name} onSelect={() => send(`/model ${entry.name}`)}>
                <span className={cn(current.includes(entry.name) && 'font-semibold text-primary')}>
                  {entry.name}
                </span>
                <span className="ml-auto text-2xs text-muted-foreground">{entry.hint}</span>
              </DropdownMenuItem>
            ))}
            <div className="flex items-center gap-1 px-2 py-1.5">
              <span className="mr-1 text-2xs text-muted-foreground">노력</span>
              {EFFORTS.map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => send(`/effort ${level}`)}
                  className={cn(
                    'rounded border border-border px-1.5 text-2xs hover:bg-muted',
                    model?.effort === level && 'border-primary text-primary'
                  )}
                >
                  {level}
                </button>
              ))}
            </div>
          </>
        ) : (
          <DropdownMenuItem disabled className="text-2xs">
            {model?.model
              ? '이 AI 는 창 안에서 모델을 바꿀 수 없습니다'
              : '에이전트가 실행되면 모델이 표시됩니다'}
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() =>
            afterMenuCloses(() => useDuduAdeStore.getState().setHandoffFrom(terminal.key))
          }
        >
          <Forward />
          다른 AI 에게 넘기기
          <span className="ml-auto text-2xs text-muted-foreground">새 창 또는 기존 창</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() =>
            afterMenuCloses(() => useDuduAdeStore.getState().setRelayFrom(terminal.key))
          }
        >
          <Workflow />
          릴레이 시작
          <span className="ml-auto text-2xs text-muted-foreground">설계부터 승인까지 차례로</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
