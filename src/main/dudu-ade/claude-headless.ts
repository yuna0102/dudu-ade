import { execFile } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { toolStatus } from './agent-instructions'

/**
 * One answer from the user's own Claude Code as JSON: no tools, no MCP, nothing saved, run in an empty temp
 * folder. Throws when claude is missing or the answer is not JSON.
 */
export async function runClaudeJson(args: {
  prompt: string
  schema: object
  model: string
  timeoutMs: number
}): Promise<unknown> {
  const claude = toolStatus().find((tool) => tool.agent === 'claude')?.path
  if (!claude) {
    throw new Error('claude 명령을 찾지 못했습니다')
  }
  const work = await mkdtemp(join(tmpdir(), 'dudu-claude-'))
  try {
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
    const result = JSON.parse(stdout) as { structured_output?: unknown; result?: string }
    if (result.structured_output) {
      return result.structured_output
    }
    const text = result.result ?? ''
    return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))
  } finally {
    await rm(work, { recursive: true, force: true }).catch(() => undefined)
  }
}
