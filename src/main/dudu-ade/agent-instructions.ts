import { existsSync } from 'node:fs'
import { readdir, readFile, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'
import { ipcMain } from 'electron'
import type {
  AgentInstructionFile,
  AgentInstructionGroup,
  AgentToolStatus,
  BoardMarkdownRead,
  BoardMarkdownWrite
} from '../../shared/dudu-ade-terminal-models'

/** Instruction file names each agent reads at the root of a project folder. */
const PROJECT_FILES: { name: string; agent: AgentInstructionGroup }[] = [
  { name: 'CLAUDE.md', agent: 'claude' },
  { name: 'AGENTS.md', agent: 'common' },
  { name: 'GEMINI.md', agent: 'antigravity' },
  { name: 'GROK.md', agent: 'grok' }
]

const TOOL_DIRS = (home: string): string[] => [
  join(home, '.local', 'bin'),
  '/usr/local/bin',
  '/opt/homebrew/bin',
  join(home, '.npm-global', 'bin')
]

const TOOLS: { agent: AgentToolStatus['agent']; command: string }[] = [
  { agent: 'claude', command: 'claude' },
  { agent: 'codex', command: 'codex' },
  { agent: 'antigravity', command: 'agy' },
  { agent: 'grok', command: 'grok' }
]

// The personal account's folder is never listed, read or written (user rule).
const isPrivate = (path: string): boolean => /\/\.claude-[^/]+\//.test(path)

/** Home-level files plus each project folder and its direct subfolders (role windows). Skills are separate. */
export async function listInstructionFiles(
  projectRoots: string[],
  home = homedir()
): Promise<AgentInstructionFile[]> {
  const files: AgentInstructionFile[] = [
    { path: join(home, '.claude', 'CLAUDE.md'), group: 'common', label: '전역 지침 (Claude)' },
    { path: join(home, '.codex', 'AGENTS.md'), group: 'codex', label: 'Codex 전역 지침' },
    {
      path: join(home, '.gemini', 'GEMINI.md'),
      group: 'antigravity',
      label: 'Antigravity 전역 지침'
    },
    { path: join(home, '.grok', 'GROK.md'), group: 'grok', label: 'Grok 전역 지침' }
  ]
  const seen = new Set(files.map((file) => file.path))
  for (const root of projectRoots) {
    const folders = [root]
    const entries = await readdir(root, { withFileTypes: true }).catch(() => [])
    for (const entry of entries) {
      if (entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'node_modules') {
        folders.push(join(root, entry.name))
      }
    }
    for (const folder of folders) {
      for (const { name, agent } of PROJECT_FILES) {
        const path = join(folder, name)
        if (seen.has(path) || !existsSync(path)) {
          continue
        }
        seen.add(path)
        const where = folder === root ? basename(root) : `${basename(root)}/${basename(folder)}`
        files.push({
          path,
          group: folder === root && agent === 'claude' ? 'common' : agent,
          label: `${where} ${name}`
        })
      }
    }
  }
  return Promise.all(
    files
      .filter((file) => !isPrivate(file.path))
      .map(async (file) => ({
        ...file,
        exists: existsSync(file.path),
        mtime: (await stat(file.path).catch(() => null))?.mtimeMs
      }))
  )
}

/** User skills: one SKILL.md per folder under ~/.claude/skills (links followed by readdir). */
/** The `description:` of a SKILL.md front matter: one line, quoted, or a folded block (`>` / `|`). */
export function frontmatterDescription(text: string): string | undefined {
  const lines = text.split('\n')
  const at = lines.findIndex((line) => line.startsWith('description:'))
  if (at === -1) {
    return undefined
  }
  let value = lines[at].replace(/^description:\s*/, '').trim()
  if (/^[>|][-+]?$/.test(value)) {
    const block: string[] = []
    for (const line of lines.slice(at + 1)) {
      if (!/^\s+\S/.test(line)) {
        break
      }
      block.push(line.trim())
    }
    value = block.join(' ')
  }
  value = value.replace(/^(['"])([\s\S]*)\1$/, '$2').trim()
  return value || undefined
}

export async function listSkillFiles(
  home = homedir(),
  projectRoots: readonly string[] = []
): Promise<AgentInstructionFile[]> {
  // Claude skills stay first; Antigravity global and workspace .agents/skills folders are added without duplicates.
  const roots = [
    join(home, '.claude', 'skills'),
    join(home, '.gemini', 'config', 'skills'),
    join(home, '.gemini', 'antigravity', 'skills'),
    join(home, '.agents', 'skills'),
    ...projectRoots.map((root) => join(root, '.agents', 'skills'))
  ]
  const seenPaths = new Set<string>()
  const seenNames = new Set<string>()
  const skills: AgentInstructionFile[] = []
  for (const root of roots) {
    if (isPrivate(root)) {
      continue
    }
    const entries = await readdir(root, { withFileTypes: true }).catch(() => [])
    for (const entry of entries) {
      const path = join(root, entry.name, 'SKILL.md')
      if (seenPaths.has(path) || seenNames.has(entry.name) || isPrivate(path)) {
        continue
      }
      const text = await readFile(path, 'utf8').catch(() => null)
      if (text === null) {
        continue
      }
      seenPaths.add(path)
      seenNames.add(entry.name)
      const description = frontmatterDescription(text)
      skills.push({
        path,
        group: 'skill',
        label: entry.name,
        exists: true,
        ...(description ? { description } : {})
      })
    }
  }
  return skills.sort((a, b) => a.label.localeCompare(b.label))
}

export function toolStatus(home = homedir()): AgentToolStatus[] {
  return TOOLS.map(({ agent, command }) => {
    const found = TOOL_DIRS(home)
      .map((dir) => join(dir, command))
      .find((path) => existsSync(path))
    return { agent, command, installed: Boolean(found), ...(found ? { path: found } : {}) }
  })
}

/** Only paths this process listed can be read or written; everything else from the renderer is refused. */
export function registerAgentInstructionHandlers(getProjectRoots: () => string[]): void {
  const listed = new Set<string>()
  const remember = (files: AgentInstructionFile[]): AgentInstructionFile[] => {
    for (const file of files) {
      listed.add(file.path)
    }
    return files
  }
  const allowed = (path: unknown): path is string =>
    typeof path === 'string' && listed.has(path) && !isPrivate(path)

  ipcMain.handle('duduAde:agentInstructions', async () =>
    remember(await listInstructionFiles(getProjectRoots()))
  )
  ipcMain.handle('duduAde:agentSkills', async () =>
    remember(await listSkillFiles(homedir(), getProjectRoots()))
  )
  ipcMain.handle('duduAde:agentTools', () => toolStatus())

  ipcMain.handle(
    'duduAde:readInstruction',
    async (_event, path: unknown): Promise<BoardMarkdownRead> => {
      if (!allowed(path)) {
        return { status: 'denied' }
      }
      try {
        return {
          status: 'ok',
          content: await readFile(path, 'utf8'),
          mtime: (await stat(path)).mtimeMs
        }
      } catch {
        return { status: 'missing' }
      }
    }
  )

  ipcMain.handle(
    'duduAde:writeInstruction',
    async (
      _event,
      args: { path?: unknown; content?: unknown; expectedMtime?: unknown }
    ): Promise<BoardMarkdownWrite> => {
      if (!allowed(args?.path) || typeof args.content !== 'string') {
        return { status: 'denied' }
      }
      const info = await stat(args.path).catch(() => null)
      if (info && info.mtimeMs !== args.expectedMtime) {
        return { status: 'conflict' }
      }
      if (!info && args.expectedMtime !== null) {
        return { status: 'missing' }
      }
      // A listed file that does not exist yet (expectedMtime null) is created; wx never overwrites one that just appeared.
      try {
        await writeFile(args.path, args.content, info ? undefined : { flag: 'wx' })
        return { status: 'ok', mtime: (await stat(args.path)).mtimeMs }
      } catch {
        // The agent's folder (for example ~/.codex) does not exist because the agent is not set up yet.
        return { status: 'missing' }
      }
    }
  )
}
