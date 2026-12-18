import { Gauge, RefreshCw } from 'lucide-react'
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
import { agentOfModel, inferProviderFromModelName, usageBucketLines } from './antigravity-models'
import { sendToCard } from './board-link-send'
import type { BoardTerminal } from './board-terminal-listing'

type Provider = 'claude' | 'codex' | 'antigravity' | 'grok'

/** Which plan's limits apply to a window, from the model name its process reports. */
export function providerOf(model: string | null | undefined): Provider {
  return inferProviderFromModelName(model)
}

export function limitsLine(limits: ProviderRateLimits | null | undefined): string {
  if (!limits) {
    return COPY.noUsage
  }
  const part = (label: string, used: number | undefined): string | null =>
    used === undefined ? null : `${label} ${Math.round(used)}%`
  const main = [
    part(COPY.session, limits.session?.usedPercent),
    part(COPY.weekly, limits.weekly?.usedPercent)
  ].filter(Boolean)
  if (main.length > 0) {
    return main.join(', ')
  }
  const buckets = usageBucketLines(limits)
  if (buckets.length > 0) {
    return buckets
      .slice(0, 2)
      .map((b) => `${b.label} ${b.usedPercent}%`)
      .join(', ')
  }
  return COPY.noUsage
}

export const limitsOf = (state: RateLimitState, provider: Provider): ProviderRateLimits | null =>
  provider === 'antigravity' ? (state.antigravity ?? state.gemini) : state[provider]

/** Card header menu: usage, quota buckets, compact and slash commands per agent (Claude and Antigravity). */
export function AgentControls({
  terminal,
  model
}: {
  terminal: BoardTerminal
  model: TerminalAgentModel | undefined
}): React.JSX.Element {
  const provider = agentOfModel(model)
  const limits = useAppStore((s) => limitsOf(s.rateLimits, provider))
  const refreshRateLimits = useAppStore((s) => s.refreshRateLimits)
  const known = Boolean(model?.model || model?.agent)
  const claude = provider === 'claude' && known
  const antigravity = provider === 'antigravity' && known
  const buckets = usageBucketLines(limits)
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
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="text-2xs font-normal text-muted-foreground">
          {model?.model ?? COPY.unknownModel}
          {model?.effort ? `, ${model.effort}` : ''}
          <br />
          {limitsLine(limits)}
          {buckets.length > 0 ? (
            <div className="mt-1.5 flex flex-col gap-1 border-t border-border/60 pt-1.5">
              {buckets.slice(0, 4).map((bucket) => (
                <div
                  key={bucket.label}
                  className="flex items-center justify-between gap-2 text-3xs"
                >
                  <span className="truncate">{bucket.label}</span>
                  <span className="shrink-0 font-mono text-foreground">{bucket.usedPercent}%</span>
                </div>
              ))}
            </div>
          ) : null}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {claude ? (
          <>
            <DropdownMenuItem onSelect={() => send('/usage')}>{COPY.usage}</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => send('/cost')}>{COPY.cost}</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => send('/compact')}>{COPY.compact}</DropdownMenuItem>
          </>
        ) : antigravity ? (
          <>
            <DropdownMenuItem onSelect={() => send('/usage')}>{COPY.usage}</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => send('/compact')}>{COPY.compact}</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => send('/model')}>{COPY.modelPicker}</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => send('/title on')}>
              {COPY.dynamicTitle}
            </DropdownMenuItem>
          </>
        ) : (
          <DropdownMenuItem disabled>{COPY.otherAgent}</DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void refreshRateLimits()}>
          <RefreshCw className="size-3.5" />
          {COPY.refreshUsage}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
