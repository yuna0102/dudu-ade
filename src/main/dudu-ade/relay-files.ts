import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { appendFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { ipcMain } from 'electron'
import type { SharedInstructionStatus } from '../../shared/dudu-ade-shared-instructions'
import type { BoardMarkdownRead, BoardMarkdownWrite } from '../../shared/dudu-ade-terminal-models'

const run = promisify(execFile)
const RELAY_LINE = '.dudu-relay/'
const IMPORT = /^@AGENTS\.md\s*$/m

/** Only a git checkout folder given as a clean absolute path is touched. */
export const isRepoFolder = (path: unknown): path is string =>
  typeof path === 'string' &&
  isAbsolute(path) &&
  !path.includes('\0') &&
  resolve(path) === path &&
  existsSync(join(path, '.git'))

/** Adds .dudu-relay/ to the repo's local exclude file (shared by all worktrees), never to .gitignore. */
export async function excludeRelayDir(repo: string): Promise<boolean> {
  const { stdout } = await run('git', ['rev-parse', '--git-path', 'info/exclude'], { cwd: repo })
  const file = resolve(repo, stdout.trim())
  const text = await readFile(file, 'utf8').catch(() => '')
  if (text.split('\n').some((line) => line.trim() === RELAY_LINE)) {
    return true
  }
  await mkdir(dirname(file), { recursive: true })
  await appendFile(file, `${text && !text.endsWith('\n') ? '\n' : ''}${RELAY_LINE}\n`)
  return true
}

const readOr = (path: string): Promise<string | null> => readFile(path, 'utf8').catch(() => null)

export async function sharedInstructionStatus(repo: string): Promise<SharedInstructionStatus> {
  const [claude, gemini] = await Promise.all(
    ['CLAUDE.md', 'GEMINI.md'].map((name) => readOr(join(repo, name)))
  )
  return {
    agents: existsSync(join(repo, 'AGENTS.md')),
    claude: { exists: claude !== null, imports: !!claude && IMPORT.test(claude) },
    gemini: { exists: gemini !== null, imports: !!gemini && IMPORT.test(gemini) }
  }
}

/**
 * Makes AGENTS.md the one shared file: creates it if missing, and has CLAUDE.md and GEMINI.md import it
 * (a new file starts with the import; an existing one gets the line added at the end). Codex reads AGENTS.md itself.
 */
export async function linkSharedInstructions(repo: string): Promise<SharedInstructionStatus> {
  const agents = join(repo, 'AGENTS.md')
  if (!existsSync(agents)) {
    await writeFile(agents, '# 공통 지침\n\n모든 AI 가 함께 지킬 규칙을 여기에 적습니다.\n', {
      flag: 'wx'
    })
  }
  for (const [name, title] of [
    ['CLAUDE.md', 'Claude 전용 지침'],
    ['GEMINI.md', 'Gemini 전용 지침']
  ]) {
    const path = join(repo, name)
    const text = await readOr(path)
    if (text === null) {
      await writeFile(path, `@AGENTS.md\n\n# ${title}\n`, { flag: 'wx' })
    } else if (!IMPORT.test(text)) {
      await appendFile(path, `${text.endsWith('\n') ? '' : '\n'}\n@AGENTS.md\n`)
    }
  }
  return sharedInstructionStatus(repo)
}

/** The only files the shared-instructions card reads and writes, always at the repo root. */
export const SHARED_NAMES = ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md']

export async function readShared(repo: string, name: string): Promise<BoardMarkdownRead> {
  const path = join(repo, name)
  const content = await readOr(path)
  return content === null
    ? { status: 'missing' }
    : { status: 'ok', content, mtime: (await stat(path)).mtimeMs }
}

/** Saves only if nobody changed the file since it was read (null: create a file that does not exist yet). */
export async function writeShared(
  repo: string,
  name: string,
  content: string,
  expectedMtime: number | null
): Promise<BoardMarkdownWrite> {
  const path = join(repo, name)
  const info = await stat(path).catch(() => null)
  if (info ? info.mtimeMs !== expectedMtime : expectedMtime !== null) {
    return { status: info ? 'conflict' : 'missing' }
  }
  await writeFile(path, content, info ? undefined : { flag: 'wx' })
  return { status: 'ok', mtime: (await stat(path)).mtimeMs }
}

/** Takes the @AGENTS.md line out of a model's own file; the rest of the file stays. */
export async function unlinkShared(repo: string, name: string): Promise<SharedInstructionStatus> {
  const path = join(repo, name)
  const text = await readOr(path)
  if (text !== null && IMPORT.test(text)) {
    await writeFile(path, text.replace(/^@AGENTS\.md[ \t]*\n?/gm, '').replace(/^\n+/, ''))
  }
  return sharedInstructionStatus(repo)
}

const sharedName = (name: unknown): name is string =>
  typeof name === 'string' && SHARED_NAMES.includes(name)

export function registerRelayFileHandlers(): void {
  ipcMain.handle('duduAde:readShared', (_event, repo: unknown, name: unknown) =>
    isRepoFolder(repo) && sharedName(name)
      ? readShared(repo, name).catch(() => ({ status: 'missing' }))
      : { status: 'denied' }
  )
  ipcMain.handle(
    'duduAde:writeShared',
    (
      _event,
      args: { repo?: unknown; name?: unknown; content?: unknown; expectedMtime?: unknown }
    ) =>
      isRepoFolder(args?.repo) &&
      sharedName(args.name) &&
      typeof args.content === 'string' &&
      (typeof args.expectedMtime === 'number' || args.expectedMtime === null)
        ? writeShared(args.repo, args.name, args.content, args.expectedMtime).catch(() => ({
            status: 'denied'
          }))
        : { status: 'denied' }
  )
  ipcMain.handle('duduAde:unlinkShared', (_event, repo: unknown, name: unknown) =>
    isRepoFolder(repo) && (name === 'CLAUDE.md' || name === 'GEMINI.md')
      ? unlinkShared(repo, name).catch(() => null)
      : null
  )
  ipcMain.handle('duduAde:excludeRelayDir', (_event, repo: unknown) =>
    isRepoFolder(repo) ? excludeRelayDir(repo).catch(() => false) : false
  )
  ipcMain.handle('duduAde:sharedInstructions', (_event, repo: unknown) =>
    isRepoFolder(repo) ? sharedInstructionStatus(repo).catch(() => null) : null
  )
  ipcMain.handle('duduAde:linkSharedInstructions', (_event, repo: unknown) =>
    isRepoFolder(repo) ? linkSharedInstructions(repo).catch(() => null) : null
  )
}
