import { useEffect, useState } from 'react'
import type {
  AgentModelOption,
  TerminalAgentKind,
  TerminalAgentModel
} from '../../../../shared/dudu-ade-terminal-models'
import type { ProviderRateLimits, RateLimitBucket } from '../../../../shared/rate-limit-types'

/** Fallback Antigravity tier aliases when `agy models` has not responded yet. */
export const DEFAULT_ANTIGRAVITY_MODELS: readonly AgentModelOption[] = [
  { id: 'pro', label: 'Gemini Pro', hint: '복잡한 설계, 교차 리뷰' },
  { id: 'flash', label: 'Gemini Flash', hint: '빠른 탐색, 일반 수정' },
  { id: 'flash_lite', label: 'Gemini Flash Lite', hint: '가벼운 반복, 요약' }
]

export const ANTIGRAVITY_EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const

export const ANTIGRAVITY_MODES: readonly { id: 'auto' | 'accept-edits' | 'plan'; label: string }[] =
  [
    { id: 'auto', label: '자동' },
    { id: 'accept-edits', label: '편집 허용' },
    { id: 'plan', label: '계획' }
  ]

let cachedModels: AgentModelOption[] | null = null
let pendingLoad: Promise<AgentModelOption[]> | null = null

/** Fetches Antigravity models from main once per renderer session, falling back to tier aliases. */
export function loadAntigravityModels(): Promise<AgentModelOption[]> {
  if (cachedModels) {
    return Promise.resolve(cachedModels)
  }
  const read = window.api?.shell?.duduAdeAntigravityModels
  if (!read) {
    return Promise.resolve([...DEFAULT_ANTIGRAVITY_MODELS])
  }
  pendingLoad ??= read()
    .then((found) => {
      const list =
        Array.isArray(found) && found.length > 0 ? found : [...DEFAULT_ANTIGRAVITY_MODELS]
      cachedModels = list
      return list
    })
    .catch(() => [...DEFAULT_ANTIGRAVITY_MODELS])
    .finally(() => {
      pendingLoad = null
    })
  return pendingLoad
}

/** Reactive list of available Antigravity models (defaults immediately, updates once discovered). */
export function useAntigravityModels(enabled = true): AgentModelOption[] {
  const [models, setModels] = useState<AgentModelOption[]>(
    () => cachedModels ?? [...DEFAULT_ANTIGRAVITY_MODELS]
  )
  useEffect(() => {
    if (!enabled) {
      return
    }
    let cancelled = false
    void loadAntigravityModels().then((list) => {
      if (!cancelled) {
        setModels(list)
      }
    })
    return () => {
      cancelled = true
    }
  }, [enabled])
  return models
}

/** Normalizes Orca runtime agent names to Dudu ADE's four provider kinds. */
export function normalizeAgentKind(agent: string | null | undefined): TerminalAgentKind | null {
  const lower = (agent ?? '').toLowerCase()
  if (lower === 'antigravity' || lower === 'gemini') {
    return 'antigravity'
  }
  if (lower === 'claude' || lower === 'claude-agent-teams') {
    return 'claude'
  }
  if (lower === 'codex') {
    return 'codex'
  }
  if (lower === 'grok') {
    return 'grok'
  }
  return null
}

/** Provider of a window: explicit detected agent wins over inferring from the model string alone. */
export function agentOfModel(
  info: Pick<TerminalAgentModel, 'agent' | 'model'> | string | null | undefined
): TerminalAgentKind {
  if (info && typeof info === 'object') {
    if (info.agent) {
      return info.agent
    }
    return inferProviderFromModelName(info.model)
  }
  return inferProviderFromModelName(info)
}

export function inferProviderFromModelName(model: string | null | undefined): TerminalAgentKind {
  const name = (model ?? '').toLowerCase()
  if (/gpt|codex|\bo\d/.test(name)) {
    return 'codex'
  }
  if (/gemini|neon|argon|carbon|hydrogen|antigravity|flash|flash_lite|^pro$/.test(name)) {
    return 'antigravity'
  }
  if (/grok/.test(name)) {
    return 'grok'
  }
  return 'claude'
}

function cleanBucketName(bucket: RateLimitBucket): string {
  // Replace middle dots and em dashes so on-screen Korean stays free of them.
  return (bucket.group ?? bucket.name).replace(/\s*[·—]\s*/g, ' ').trim()
}

/** Formats per-model quota pools (Antigravity buckets) as compact Korean lines. */
export function usageBucketLines(
  limits: ProviderRateLimits | null | undefined
): { label: string; usedPercent: number; reset: string | null }[] {
  const buckets = limits?.buckets ?? []
  return buckets
    .filter((b) => Number.isFinite(b.usedPercent))
    .map((b) => {
      const win =
        b.windowMinutes === 300
          ? '5시간'
          : b.windowMinutes === 10_080
            ? '주간'
            : b.windowName
              ? b.windowName.replace(/\s*[·—]\s*/g, ' ')
              : ''
      const base = cleanBucketName(b)
      return {
        label: win && !base.includes(win) ? `${base} (${win})` : base,
        usedPercent: Math.min(100, Math.max(0, Math.round(b.usedPercent))),
        reset:
          b.resetDescription ??
          (b.resetsAt
            ? new Date(b.resetsAt).toLocaleString('ko-KR', {
                month: 'numeric',
                day: 'numeric',
                hour: 'numeric',
                minute: '2-digit'
              })
            : null)
      }
    })
}
