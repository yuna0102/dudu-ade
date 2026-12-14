import { open, readFile, readdir, stat } from 'node:fs/promises'
import { basename, dirname, join, relative } from 'node:path'
import { ipcMain } from 'electron'
import type { AgentActivity } from '../../shared/dudu-ade-code-board'
import type { ClaudePane } from './terminal-agent-models'
import { terminalLog } from './transcript-assets'
import { isExcludedPath } from './user-paths'

/** Edits older than this are not "what the agent is doing now". */
export const ACTIVITY_WINDOW_MS = 30 * 60 * 1000
// The end of a log holds the recent turns; earlier bytes are never needed here.
const TAIL_BYTES = 768 * 1024
const EDIT_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit'])
const AGENT_MEMORY_PATH = /\/\.claude(?:-[^/]*)?\//

type Edit = { file: string; at: number }

/** File edits in log lines: tool calls of the edit tools, with the line's own time. */
export function editsInLines(text: string, since: number): Edit[] {
  const edits: Edit[] = []
  for (const line of text.split('\n')) {
    if (!line.includes('"tool_use"') || !line.includes('file_path')) {
      continue
    }
    let entry: { timestamp?: unknown; message?: { content?: unknown } }
    try {
      entry = JSON.parse(line)
    } catch {
      continue
    }
    const at = typeof entry.timestamp === 'string' ? Date.parse(entry.timestamp) : Number.NaN
    if (!(at >= since)) {
      continue
    }
    const blocks = Array.isArray(entry.message?.content) ? entry.message.content : []
    for (const block of blocks as { type?: unknown; name?: unknown; input?: unknown }[]) {
      const input = block?.input as { file_path?: unknown; notebook_path?: unknown } | undefined
      const file = input?.file_path ?? input?.notebook_path
      if (
        block?.type === 'tool_use' &&
        EDIT_TOOLS.has(String(block.name)) &&
        typeof file === 'string' &&
        file.startsWith('/') &&
        !AGENT_MEMORY_PATH.test(file)
      ) {
        edits.push({ file, at })
      }
    }
  }
  return edits
}

export async function tail(path: string): Promise<string> {
  const handle = await open(path, 'r')
  try {
    const { size } = await handle.stat()
    const start = Math.max(0, size - TAIL_BYTES)
    const buffer = Buffer.alloc(size - start)
    await handle.read(buffer, 0, buffer.length, start)
    const text = buffer.toString('utf8')
    // A cut first line is half a record.
    return start > 0 ? text.slice(text.indexOf('\n') + 1) : text
  } finally {
    await handle.close()
  }
}

/** A JSON object, or an empty one when the file is missing or half-written. */
export function parseJsonOr(text: string | null): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(text ?? '{}')
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

const repoCache = new Map<string, { root: string; gitPath: string } | null>()

/** The repository folder holding a file: the nearest folder with a .git entry. */
async function repoOf(file: string): Promise<{ root: string; gitPath: string } | null> {
  let dir = dirname(file)
  const seen: string[] = []
  while (dir !== dirname(dir)) {
    if (repoCache.has(dir)) {
      const found = repoCache.get(dir) ?? null
      seen.forEach((entry) => repoCache.set(entry, found))
      return found
    }
    seen.push(dir)
    const gitPath = join(dir, '.git')
    if (await stat(gitPath).catch(() => null)) {
      const found = { root: dir, gitPath }
      seen.forEach((entry) => repoCache.set(entry, found))
      return found
    }
    dir = dirname(dir)
  }
  // Not cached: a folder can become a repository later.
  return null
}

/** The checked-out branch of a repository or worktree (.git is a folder, or a file naming the worktree's folder). */
export async function branchOf(gitPath: string): Promise<string> {
  const info = await stat(gitPath).catch(() => null)
  let gitDir = gitPath
  if (info?.isFile()) {
    const pointer = /^gitdir:\s*(.+)$/m.exec(await readFile(gitPath, 'utf8').catch(() => ''))?.[1]
    if (!pointer) {
      return '?'
    }
    gitDir = pointer.startsWith('/') ? pointer.trim() : join(dirname(gitPath), pointer.trim())
  }
  const head = (await readFile(join(gitDir, 'HEAD'), 'utf8').catch(() => '')).trim()
  return /^ref: refs\/heads\/(.+)$/.exec(head)?.[1] ?? (head.slice(0, 7) || '?')
}

export async function subagentLogs(
  logPath: string,
  since: number
): Promise<{ path: string; id: string; description: string }[]> {
  const dir = join(logPath.replace(/\.jsonl$/, ''), 'subagents')
  const names = (await readdir(dir).catch(() => [] as string[])).filter((n) => n.endsWith('.jsonl'))
  const found: { path: string; id: string; description: string }[] = []
  for (const name of names) {
    const path = join(dir, name)
    const info = await stat(path).catch(() => null)
    if (!info || info.mtimeMs < since) {
      continue
    }
    const meta = parseJsonOr(
      await readFile(path.replace(/\.jsonl$/, '.meta.json'), 'utf8').catch(() => null)
    ) as { description?: unknown }
    found.push({
      path,
      id: basename(name, '.jsonl'),
      description:
        typeof meta.description === 'string' ? meta.description.slice(0, 80) : '하위 작업'
    })
  }
  return found
}

/** Groups one agent's edits by repository and branch; files outside a repository or in excluded folders drop out. */
async function groupEdits(
  paneKey: string,
  subagent: AgentActivity['subagent'],
  edits: Edit[]
): Promise<AgentActivity[]> {
  const groups = new Map<string, AgentActivity>()
  for (const edit of edits) {
    if (isExcludedPath(edit.file)) {
      continue
    }
    const repo = await repoOf(edit.file)
    if (!repo) {
      continue
    }
    const key = repo.root
    const group =
      groups.get(key) ??
      ({
        paneKey,
        subagent,
        repo: repo.root,
        repoName: basename(repo.root),
        branch: await branchOf(repo.gitPath),
        files: [],
        lastAt: 0
      } satisfies AgentActivity)
    const path = relative(repo.root, edit.file)
    const known = group.files.find((file) => file.path === path)
    if (known) {
      known.at = Math.max(known.at, edit.at)
    } else {
      group.files.push({ path, at: edit.at })
    }
    group.lastAt = Math.max(group.lastAt, edit.at)
    groups.set(key, group)
  }
  return [...groups.values()].map((group) => ({
    ...group,
    files: group.files.sort((a, b) => b.at - a.at).slice(0, 20)
  }))
}

/** What every open Claude window and its sub-agents changed in the last half hour, by repository and branch. */
export async function readAgentActivity(
  readPanes: () => Promise<ClaudePane[]>,
  now = Date.now()
): Promise<AgentActivity[]> {
  const since = now - ACTIVITY_WINDOW_MS
  const result: AgentActivity[] = []
  for (const pane of await readPanes()) {
    const log = await terminalLog(pane)
    if (!log) {
      continue
    }
    const info = await stat(log.logPath).catch(() => null)
    if (info && info.mtimeMs >= since) {
      const text = await tail(log.logPath).catch(() => '')
      result.push(...(await groupEdits(pane.paneKey, null, editsInLines(text, since))))
    }
    for (const sub of await subagentLogs(log.logPath, since)) {
      const text = await tail(sub.path).catch(() => '')
      result.push(
        ...(await groupEdits(
          pane.paneKey,
          { id: sub.id, description: sub.description },
          editsInLines(text, since)
        ))
      )
    }
  }
  return result.sort((a, b) => b.lastAt - a.lastAt)
}

export function registerAgentActivityHandler(readPanes: () => Promise<ClaudePane[]>): void {
  let running: Promise<AgentActivity[]> | null = null
  ipcMain.handle('duduAde:agentActivity', () => {
    running ??= readAgentActivity(readPanes).finally(() => {
      running = null
    })
    return running
  })
}
