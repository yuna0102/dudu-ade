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
import {
  ANTIGRAVITY_EFFORTS,
  ANTIGRAVITY_MODES,
  agentOfModel,
  useAntigravityModels
} from './antigravity-models'
import { ModelBadge } from './BoardAgentBadges'
import { afterMenuCloses } from './after-menu'
import { sendToCard } from './board-link-send'
import type { SlotAgent } from './board-templates'
import type { BoardTerminal } from './board-terminal-listing'
import { cardDisplayTitle } from './BoardTerminalCard'
import { useDuduAdeStore } from './dudu-ade-store'
import { switchAgent } from './switch-agent'
import { useAgentTools } from './use-agent-tools'

const CLAUDE_MODELS: { name: string; hint: string }[] = [
  { name: 'fable', hint: '설계, 태스크 분해' },
  { name: 'opus', hint: '구현, 최종 승인' },
  { name: 'sonnet', hint: '일반 수정' },
  { name: 'haiku', hint: '단순 반복, 빠른 답' }
]
type OtherAgent = { agent: SlotAgent; model: string; label: string; hint: string }

/** What a window can change to outside its own company: a few that differ in kind, not every variant. */
export function otherAgents(
  now: string,
  agyModels: readonly { id: string; label: string; hint?: string }[]
): OtherAgent[] {
  const families = new Set<string>()
  const gemini = agyModels.filter(({ label }) => {
    const family = label.replace(/\s*\(.*$/, '')
    return !families.has(family) && families.add(family)
  })
  return [
    ...CLAUDE_MODELS.map(({ name, hint }) => ({
      agent: 'claude' as const,
      model: name,
      label: `Claude ${name[0].toUpperCase()}${name.slice(1)}`,
      hint
    })),
    ...gemini.slice(0, 3).map(({ id, label, hint = '' }) => ({
      agent: 'antigravity' as const,
      model: id,
      label: label.replace(/\s*\(.*$/, ''),
      hint
    })),
    { agent: 'codex' as const, model: '', label: 'Codex', hint: 'OpenAI 기본 모델' }
  ].filter((entry) => entry.agent !== now)
}

const CLAUDE_EFFORTS = ['low', 'medium', 'high', 'xhigh'] as const

/**
 * The model a window runs on, always in its header. Claude Code and Antigravity (Gemini) windows switch model and
 * effort in place; for any window the menu leads to handing the work to another AI.
 */
export function ModelChip({
  terminal,
  model
}: {
  terminal: BoardTerminal
  model: TerminalAgentModel | undefined
}): React.JSX.Element {
  const known = Boolean(model?.model || model?.agent)
  const provider = agentOfModel(model)
  // Slash commands only go to a window known to run Claude Code or Antigravity; a plain shell would run them as commands.
  const claude = known && provider === 'claude'
  const antigravity = known && provider === 'antigravity'
  const agyModels = useAntigravityModels(known)
  const tools = useAgentTools()
  // A paired Mac's window is changed on that Mac; a chat card keeps its own provider.
  const others =
    known && !terminal.hostId && !terminal.chat
      ? otherAgents(provider, agyModels).filter((entry) => tools.includes(entry.agent))
      : []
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
      <DropdownMenuContent
        align="start"
        className="max-h-[70vh] w-72 overflow-y-auto scrollbar-sleek"
      >
        <DropdownMenuLabel className="text-2xs font-normal text-muted-foreground">
          이 창에서 바로 바꾸기
        </DropdownMenuLabel>
        {claude ? (
          <>
            {CLAUDE_MODELS.map((entry) => (
              <DropdownMenuItem key={entry.name} onSelect={() => send(`/model ${entry.name}`)}>
                <span className={cn(current.includes(entry.name) && 'font-semibold text-primary')}>
                  {entry.name}
                </span>
                <span className="ml-auto text-2xs text-muted-foreground">{entry.hint}</span>
              </DropdownMenuItem>
            ))}
            <div className="flex items-center gap-1 px-2 py-1.5">
              <span className="mr-1 text-2xs text-muted-foreground">노력</span>
              {CLAUDE_EFFORTS.map((level) => (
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
        ) : antigravity ? (
          <>
            {agyModels.slice(0, 8).map((entry) => {
              const active =
                current === entry.id.toLowerCase() || current === entry.label.toLowerCase()
              return (
                <DropdownMenuItem key={entry.id} onSelect={() => send(`/model ${entry.id}`)}>
                  <span className={cn('truncate', active && 'font-semibold text-primary')}>
                    {entry.label}
                  </span>
                  {entry.hint ? (
                    <span className="ml-auto shrink-0 text-2xs text-muted-foreground">
                      {entry.hint}
                    </span>
                  ) : null}
                </DropdownMenuItem>
              )
            })}
            <DropdownMenuItem onSelect={() => send('/model')}>
              <span className="text-2xs text-muted-foreground">모델 선택기 열기 (/model)</span>
            </DropdownMenuItem>
            <div className="flex flex-wrap items-center gap-1 px-2 py-1.5">
              <span className="mr-1 text-2xs text-muted-foreground">노력</span>
              {ANTIGRAVITY_EFFORTS.map((level) => (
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
            <div className="flex flex-wrap items-center gap-1 px-2 pb-1.5">
              <span className="mr-1 text-2xs text-muted-foreground">모드</span>
              {ANTIGRAVITY_MODES.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => send(`/mode ${mode.id}`)}
                  className="rounded border border-border px-1.5 text-2xs hover:bg-muted"
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </>
        ) : (
          <DropdownMenuItem disabled className="text-2xs">
            {known
              ? '이 AI 는 창 안에서 모델을 바꿀 수 없습니다'
              : '에이전트가 실행되면 모델이 표시됩니다'}
          </DropdownMenuItem>
        )}
        {others.length > 0 ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-2xs font-normal text-muted-foreground">
              다른 AI로 바꾸기. 지금 대화를 이어받습니다
            </DropdownMenuLabel>
            {others.map((entry) => (
              <DropdownMenuItem
                key={`${entry.agent}:${entry.model}`}
                onSelect={() =>
                  void switchAgent({
                    from: terminal,
                    name: cardDisplayTitle(terminal, useDuduAdeStore.getState().board.names),
                    ...entry
                  })
                }
              >
                <span className="truncate">{entry.label}</span>
                <span className="ml-auto shrink-0 text-2xs text-muted-foreground">
                  {entry.hint}
                </span>
              </DropdownMenuItem>
            ))}
          </>
        ) : null}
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
