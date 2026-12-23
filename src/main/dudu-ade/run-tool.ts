import { execFile } from 'node:child_process'
import { homedir } from 'node:os'

export type ToolRun = { ok: boolean; out: string }

/** Runs one command from the home folder, so folder settings never colour the answer. Never throws. */
export function runTool(
  command: string,
  args: string[],
  options: { timeoutMs?: number; input?: string } = {}
): Promise<ToolRun> {
  return new Promise((resolve) => {
    const child = execFile(
      command,
      args,
      {
        cwd: homedir(),
        timeout: options.timeoutMs ?? 15_000,
        maxBuffer: 4 * 1024 * 1024,
        env: { ...process.env, AGY_CLI_DISABLE_AUTO_UPDATE: 'true' }
      },
      (error, out) => resolve({ ok: !error, out })
    )
    // A command that ends before reading its input must not crash the app.
    child.stdin?.on('error', () => undefined)
    child.stdin?.end(options.input)
  })
}
