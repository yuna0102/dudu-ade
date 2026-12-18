import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { ipcMain } from 'electron'
import { parseAntigravityModels } from '../../shared/commit-message-model-parsers'
import type { AgentModelOption } from '../../shared/dudu-ade-terminal-models'
import { toolStatus } from './agent-instructions'

const MODELS_TIMEOUT_MS = 8_000
const CACHE_TTL_MS = 5 * 60_000

/** Built-in Antigravity aliases used when `agy models` has not answered yet or is unavailable. */
export const FALLBACK_ANTIGRAVITY_MODELS: readonly AgentModelOption[] = [
  { id: 'pro', label: 'Gemini Pro', hint: '복잡한 설계, 교차 리뷰' },
  { id: 'flash', label: 'Gemini Flash', hint: '빠른 탐색, 일반 수정' },
  { id: 'flash_lite', label: 'Gemini Flash Lite', hint: '가벼운 반복, 요약' }
]

let cached: { at: number; models: AgentModelOption[] } | null = null

function hintFor(id: string, label: string): string | undefined {
  const lower = `${id} ${label}`.toLowerCase()
  if (lower.includes('carbon')) {
    return '긴 작업, 대형 구조'
  }
  if (lower.includes('neon')) {
    return '깊은 추론, 교차 리뷰'
  }
  if (lower.includes('pro') || lower.includes('argon')) {
    return '설계, 복합 구현'
  }
  if (lower.includes('lite')) {
    return '가벼운 반복, 요약'
  }
  if (lower.includes('flash') || lower.includes('hydrogen')) {
    return '빠른 탐색, 일반 작업'
  }
  if (lower.includes('orchestrator')) {
    return '계획과 실행 자동 배분'
  }
  return undefined
}

/** Parses `agy models` stdout into board-friendly model choices, with optional Korean hints. */
export function parseAgyModelOptions(stdout: string): AgentModelOption[] {
  const parsed = parseAntigravityModels(stdout)
  return parsed.map((entry) => {
    const hint = hintFor(entry.id, entry.label)
    return {
      id: entry.id,
      label: entry.label,
      ...(hint ? { hint } : {})
    }
  })
}

/** Reads the user's configured default Antigravity model from settings.json when present. */
export async function readAntigravityDefaultModel(home = homedir()): Promise<string | null> {
  const candidates = [
    join(home, '.gemini', 'antigravity-cli', 'settings.json'),
    join(home, '.gemini', 'settings.json')
  ]
  for (const path of candidates) {
    try {
      const parsed = JSON.parse(await readFile(path, 'utf8')) as {
        model?: unknown
        defaultModel?: unknown
      }
      const value =
        typeof parsed.model === 'string'
          ? parsed.model
          : typeof parsed.defaultModel === 'string'
            ? parsed.defaultModel
            : null
      if (value?.trim()) {
        return value.trim()
      }
    } catch {
      continue
    }
  }
  return null
}

/** Runs `agy models` once per cache window; falls back to standard Antigravity tier aliases. */
export async function listAntigravityModels(now = Date.now()): Promise<AgentModelOption[]> {
  if (cached && now - cached.at < CACHE_TTL_MS) {
    return cached.models
  }
  const agy = toolStatus().find((tool) => tool.agent === 'antigravity')?.path ?? 'agy'
  const stdout = await new Promise<string>((resolve) => {
    const child = execFile(
      agy,
      ['models'],
      {
        timeout: MODELS_TIMEOUT_MS,
        maxBuffer: 2 * 1024 * 1024,
        env: { ...process.env, AGY_CLI_DISABLE_AUTO_UPDATE: 'true' }
      },
      (error, out) => resolve(error ? '' : out)
    )
    child.stdin?.end()
  })
  const parsed = parseAgyModelOptions(stdout)
  const models = parsed.length > 0 ? parsed : [...FALLBACK_ANTIGRAVITY_MODELS]
  // Only cache live CLI output for the full TTL; fallback retries sooner if agy signs in later.
  cached = { at: parsed.length > 0 ? now : now - CACHE_TTL_MS + 30_000, models }
  return models
}

export function registerAntigravityModelsHandler(): void {
  ipcMain.handle('duduAde:antigravityModels', () => listAntigravityModels())
}
