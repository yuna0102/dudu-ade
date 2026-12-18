import { execFile } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { toolStatus } from './agent-instructions'

function extractJsonObject(text: string): unknown {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start === -1 || end === -1 || end < start) {
    throw new Error('응답에서 JSON 을 찾지 못했습니다')
  }
  return JSON.parse(text.slice(start, end + 1))
}

function isEnvelopeObject(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false
  }
  const rec = value as Record<string, unknown>
  return (
    'structured_output' in rec ||
    'is_error' in rec ||
    'result' in rec ||
    'response' in rec ||
    (typeof rec.status === 'string' && ('error' in rec || 'command' in rec))
  )
}

/** Parses structured JSON output from either Claude Code or Antigravity (`agy -p --output-format json`). */
export function parseHeadlessJsonOutput(stdout: string): unknown {
  const trimmed = stdout.trim()
  const lines = trimmed
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('{'))
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    let parsed: Record<string, unknown>
    try {
      const candidate: unknown = JSON.parse(lines[i])
      if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
        continue
      }
      parsed = candidate as Record<string, unknown>
    } catch {
      continue
    }
    if (parsed.is_error === true || parsed.status === 'ERROR') {
      const detail =
        typeof parsed.error === 'string'
          ? parsed.error
          : typeof parsed.result === 'string'
            ? parsed.result
            : 'CLI 응답 오류'
      throw new Error(detail)
    }
    if (parsed.structured_output && typeof parsed.structured_output === 'object') {
      return parsed.structured_output
    }
    if (typeof parsed.response === 'string' && parsed.response.trim()) {
      return extractJsonObject(parsed.response)
    }
    if (typeof parsed.result === 'string' && parsed.result.trim()) {
      return extractJsonObject(parsed.result)
    }
    if (parsed.result && typeof parsed.result === 'object' && !Array.isArray(parsed.result)) {
      const inner = parsed.result as Record<string, unknown>
      if (inner.status === 'ERROR' || inner.is_error === true) {
        throw new Error(typeof inner.error === 'string' ? inner.error : 'CLI 응답 오류')
      }
      if (typeof inner.response === 'string' && inner.response.trim()) {
        return extractJsonObject(inner.response)
      }
      if (!isEnvelopeObject(inner)) {
        return inner
      }
    }
    if (isEnvelopeObject(parsed)) {
      throw new Error('CLI 응답에 구조화된 JSON 결과가 없습니다')
    }
    return parsed
  }
  const fallback = extractJsonObject(trimmed)
  if (isEnvelopeObject(fallback)) {
    throw new Error('CLI 응답에 구조화된 JSON 결과가 없습니다')
  }
  return fallback
}

function mapModelForAgy(claudeModel: string): string {
  const lower = claudeModel.toLowerCase()
  if (lower.includes('haiku')) {
    return 'flash_lite'
  }
  if (lower.includes('sonnet')) {
    return 'flash'
  }
  return 'pro'
}

async function runAgyJson(
  agyPath: string,
  work: string,
  args: { prompt: string; schema: object; model: string; timeoutMs: number }
): Promise<unknown> {
  const stdout = await new Promise<string>((resolve, reject) => {
    const child = execFile(
      agyPath,
      [
        '-p',
        args.prompt,
        '--model',
        mapModelForAgy(args.model),
        '--output-format',
        'json',
        '--json-schema',
        JSON.stringify(args.schema),
        '--disable-slash-commands',
        '--sandbox'
      ],
      {
        cwd: work,
        timeout: args.timeoutMs,
        maxBuffer: 5 * 1024 * 1024,
        env: { ...process.env, AGY_CLI_DISABLE_AUTO_UPDATE: 'true' }
      },
      (error, out) => (error ? reject(error) : resolve(out))
    )
    child.stdin?.end()
  })
  return parseHeadlessJsonOutput(stdout)
}

/**
 * One answer as JSON: uses the user's Claude Code when installed (never silently forwarding prompts to another
 * provider on Claude errors), and uses Antigravity (`agy -p`) only when Claude Code is not installed.
 */
export async function runClaudeJson(args: {
  prompt: string
  schema: object
  model: string
  timeoutMs: number
}): Promise<unknown> {
  const tools = toolStatus()
  const claude = tools.find((tool) => tool.agent === 'claude')?.path
  const agy = tools.find((tool) => tool.agent === 'antigravity')?.path
  if (!claude && !agy) {
    throw new Error('claude 또는 agy 명령을 찾지 못했습니다')
  }
  const work = await mkdtemp(join(tmpdir(), 'dudu-claude-'))
  try {
    if (claude) {
      const stdout = await new Promise<string>((resolve, reject) => {
        // stdin is closed right away, or claude waits a few seconds for piped input.
        const child = execFile(
          claude,
          [
            '-p',
            args.prompt,
            '--tools',
            '',
            '--model',
            args.model,
            '--output-format',
            'json',
            '--json-schema',
            JSON.stringify(args.schema),
            '--no-session-persistence',
            '--strict-mcp-config'
          ],
          { cwd: work, timeout: args.timeoutMs, maxBuffer: 5 * 1024 * 1024 },
          (error, out) => (error ? reject(error) : resolve(out))
        )
        child.stdin?.end()
      })
      return parseHeadlessJsonOutput(stdout)
    }
    return await runAgyJson(agy!, work, args)
  } finally {
    await rm(work, { recursive: true, force: true }).catch(() => undefined)
  }
}
