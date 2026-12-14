import { Gauge } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useAppStore } from '@/store'
import type { ProviderRateLimits, RateLimitState } from '../../../../shared/rate-limit-types'
import type { TerminalAgentModel } from '../../../../shared/dudu-ade-terminal-models'
import { AGENT_CONTROLS_COPY as COPY } from './agents-copy'
import { sendToCard } from './board-link-send'
import type { BoardTerminal } from './board-terminal-listing'

type Provider = 'claude' | 'codex' | 'antigravity' | 'grok'

/** Which plan's limits apply to a window, from the model name its process reports. */
export function providerOf(model: string | null | undefined): Provider {
  const name = (model ?? '').toLowerCase()
  if (/gpt|codex|o\d/.test(name)) {
    return 'codex'
  }
  if (/gemini|neon/.test(name)) {
    return 'antigravity'
  }
  if (/grok/.test(name)) {
    return 'grok'
  }
  return 'claude'
}

export function limitsLine(limits: ProviderRateLimits | null | undefined): string {
  if (!limits || (!limits.session && !limits.weekly)) {
    return COPY.noUsage
  }
  const part = (label: string, used: number | undefined): string | null =>
    used === undefined ? null : `${label} ${Math.round(used)}%`
  return [
    part(COPY.session, limits.session?.usedPercent),
    part(COPY.weekly, limits.weekly?.usedPercent)
  ]
    .filter(Boolean)
    .join(', ')
}

export const limitsOf = (state: RateLimitState, provider: Provider): ProviderRateLimits | null =>
  state[provider]

/** Card header menu: usage and cost, compact (model and effort moved to the model chip). Each item types the agent's own command. */
export function AgentControls({
  terminal,
  model
}: {
  terminal: BoardTerminal
  model: TerminalAgentModel | undefined
}): React.JSX.Element {
  const provider = providerOf(model?.model)
  const limits = useAppStore((s) => limitsOf(s.rateLimits, provider))
  // Slash commands below are Claude Code's; other agents get only the usage line.
  const claude = provider === 'claude' && !!model?.model
  const send = (command: string): void => {
    void sendToCard(terminal, command)
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={COPY.menu}
          title={`${COPY.menu}: ${limitsLine(limits)}`}
        >
          <Gauge />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="text-2xs font-normal text-muted-foreground">
          {model?.model ?? COPY.unknownModel}
          {model?.effort ? `, ${model.effort}` : ''}
          <br />
          {limitsLine(limits)}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {claude ? (
          <>
            <DropdownMenuItem onSelect={() => send('/usage')}>{COPY.usage}</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => send('/cost')}>{COPY.cost}</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => send('/compact')}>{COPY.compact}</DropdownMenuItem>
          </>
        ) : (
          <DropdownMenuItem disabled>{COPY.otherAgent}</DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
