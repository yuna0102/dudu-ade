import type { RateLimitState, RateLimitWindow } from '../../../../shared/rate-limit-types'
import { providerOf } from './AgentControls'
import { memberOf, type RelayNode } from './relay'

/** How much of its account's limit a node's AI has used, from the provider's 5-hour or 7-day window. */
export type NodeUsage = {
  percent: number
  resetsAt: number | null
  reset: string | null
  /** The raw window is used up; rounding 99.6 to 100 does not count. */
  limited: boolean
}

/** The AI a node runs on: its window's model when known, otherwise the AI it opens new windows with. */
export const nodeAgent = (
  node: Pick<RelayNode, 'member'>,
  model: string | null | undefined
): string => (model ? providerOf(model) : memberOf(node.member).agent)

/** The tighter of the 5-hour and 7-day windows of the node's provider; null when the app has no usage for it. */
export function usageFor(agent: string, limits: RateLimitState | undefined): NodeUsage | null {
  const provider =
    agent === 'claude'
      ? limits?.claude
      : agent === 'codex'
        ? limits?.codex
        : agent === 'grok'
          ? limits?.grok
          : (limits?.antigravity ?? limits?.gemini)
  const windows = [provider?.session, provider?.weekly].filter(
    (w): w is RateLimitWindow => !!w && Number.isFinite(w.usedPercent)
  )
  if (windows.length === 0) {
    return null
  }
  const tight = windows.toSorted((a, b) => b.usedPercent - a.usedPercent)[0]
  return {
    percent: Math.min(100, Math.max(0, Math.round(tight.usedPercent))),
    resetsAt: tight.resetsAt,
    reset: tight.resetDescription,
    limited: tight.usedPercent >= 100
  }
}

export const isLimited = (usage: NodeUsage | null): boolean => !!usage?.limited
