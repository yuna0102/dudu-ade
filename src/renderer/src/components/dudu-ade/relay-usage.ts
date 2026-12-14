import type { TerminalAgentModel } from '../../../../shared/dudu-ade-terminal-models'
import type {
  RateLimitBucket,
  RateLimitState,
  RateLimitWindow
} from '../../../../shared/rate-limit-types'
import { agentOfModel } from './antigravity-models'
import { memberOf, type RelayNode } from './relay'

/** How much of its account's limit a node's AI has used, from the provider's 5-hour, 7-day or model pool window. */
export type NodeUsage = {
  percent: number
  resetsAt: number | null
  reset: string | null
  /** The raw window is used up; rounding 99.6 to 100 does not count. */
  limited: boolean
}

/** The AI a node runs on: its window's detected agent/model when known, otherwise the AI it opens new windows with. */
export const nodeAgent = (
  node: Pick<RelayNode, 'member'>,
  modelInfo: Pick<TerminalAgentModel, 'agent' | 'model'> | string | null | undefined
): string => {
  if (typeof modelInfo === 'string' && modelInfo) {
    return agentOfModel(modelInfo)
  }
  if (modelInfo && typeof modelInfo === 'object' && (modelInfo.agent || modelInfo.model)) {
    return agentOfModel(modelInfo)
  }
  return memberOf(node.member).agent
}

const GENERIC_AGENT_MODELS = new Set(['antigravity', 'gemini', 'claude', 'codex', 'grok'])

function isSpecificModel(model: string | null | undefined): boolean {
  const lower = (model ?? '').trim().toLowerCase()
  return lower.length > 0 && !GENERIC_AGENT_MODELS.has(lower)
}

function isFlashLiteText(lower: string): boolean {
  return /flash[\s_-]*lite/.test(lower)
}

function matchingBuckets(
  buckets: readonly RateLimitBucket[],
  model: string | null | undefined
): RateLimitBucket[] {
  const lower = (model ?? '').trim().toLowerCase()
  if (!lower || buckets.length === 0) {
    return []
  }
  const bucketText = (b: RateLimitBucket): string => `${b.group ?? ''} ${b.name}`.toLowerCase()
  if (isFlashLiteText(lower)) {
    return buckets.filter((b) => isFlashLiteText(bucketText(b)))
  }
  if (lower.includes('flash') || lower.includes('hydrogen')) {
    return buckets.filter((b) => {
      const text = bucketText(b)
      return (text.includes('flash') || text.includes('hydrogen')) && !isFlashLiteText(text)
    })
  }
  const token = lower.includes('neon')
    ? 'neon'
    : lower.includes('carbon')
      ? 'carbon'
      : lower.includes('argon')
        ? 'argon'
        : /\bpro\b/.test(lower)
          ? 'pro'
          : lower.includes('claude') || lower.includes('opus') || lower.includes('sonnet')
            ? 'claude'
            : ''
  if (!token) {
    return []
  }
  return buckets.filter((b) => bucketText(b).includes(token))
}

function formatReset(win: RateLimitWindow): string | null {
  if (win.resetDescription) {
    return win.resetDescription
  }
  if (!win.resetsAt) {
    return null
  }
  return new Date(win.resetsAt).toLocaleString('ko-KR', {
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  })
}

/**
 * The tighter quota window (or model bucket) of the node's provider; null when the app has no usage for it.
 * When a specific model is known and matches no bucket, unrelated model pools are never used so an exhausted
 * Flash pool cannot stall a Pro node.
 */
export function usageFor(
  agent: string,
  limits: RateLimitState | undefined,
  model?: string | null
): NodeUsage | null {
  const provider =
    agent === 'claude'
      ? limits?.claude
      : agent === 'codex'
        ? limits?.codex
        : agent === 'grok'
          ? limits?.grok
          : (limits?.antigravity ?? limits?.gemini)
  const buckets = (provider?.buckets ?? []).filter((b) => Number.isFinite(b.usedPercent))
  const specific = isSpecificModel(model)
  const matched = specific ? matchingBuckets(buckets, model) : []
  const candidates: RateLimitWindow[] =
    matched.length > 0
      ? matched
      : (specific
          ? [provider?.session, provider?.weekly]
          : [provider?.session, provider?.weekly, ...buckets]
        ).filter((w): w is RateLimitWindow => !!w && Number.isFinite(w.usedPercent))
  if (candidates.length === 0) {
    return null
  }
  const tight = candidates.toSorted((a, b) => b.usedPercent - a.usedPercent)[0]
  return {
    percent: Math.min(100, Math.max(0, Math.round(tight.usedPercent))),
    resetsAt: tight.resetsAt,
    reset: formatReset(tight),
    limited: tight.usedPercent >= 100
  }
}

export const isLimited = (usage: NodeUsage | null): boolean => !!usage?.limited
