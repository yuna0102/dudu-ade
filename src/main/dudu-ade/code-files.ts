import { readFileSync, writeFileSync } from 'node:fs'
import { readFile, realpath, stat } from 'node:fs/promises'
import { basename, extname, isAbsolute, join, resolve } from 'node:path'
import { app, dialog, ipcMain } from 'electron'
import { CODE_FILE_EXTENSIONS, type CodeFileRead } from '../../shared/dudu-ade-code-board'
import { isInside } from './board-markdown-paths'
import { outRoot } from './user-paths'

const MAX_BYTES = 1024 * 1024
const approvedFile = (): string => join(app.getPath('userData'), 'dudu-ade-code-approved.json')

// A relay's head writes next.json and each node writes a result .md, in whatever worktree the relay runs in.
const RELAY_NEXT = /\/\.dudu-relay\/[A-Za-z0-9_-]+\/(?:next\.json|[^/]+\.md)$/

// Key and credential files stay out of cards even when their extension is a code one.
const SECRET_NAME = /^\.env|secret|credential|service[-_]?account|private[-_]?key/i

export function isCodeFileName(path: string): boolean {
  return (
    CODE_FILE_EXTENSIONS.includes(extname(path).slice(1).toLowerCase()) &&
    !SECRET_NAME.test(basename(path))
  )
}

/** A code card may read a code file the user picked, or one inside an open project or the results folder. */
export function isReadableCodePath(
  path: unknown,
  allowed: { roots: readonly string[]; approved: ReadonlySet<string> }
): path is string {
  if (
    typeof path !== 'string' ||
    !isAbsolute(path) ||
    path.includes('\0') ||
    resolve(path) !== path
  ) {
    return false
  }
  return (
    isCodeFileName(path) &&
    (allowed.approved.has(path) ||
      RELAY_NEXT.test(path) ||
      allowed.roots.some((root) => isInside(root, path)))
  )
}

function loadApproved(): Set<string> {
  try {
    const list = JSON.parse(readFileSync(approvedFile(), 'utf8')) as unknown
    return new Set(
      Array.isArray(list) ? list.filter((p): p is string => typeof p === 'string') : []
    )
  } catch {
    return new Set()
  }
}

/** Read-only: code cards show and copy file text, they never write or run anything. */
export function registerCodeFileHandlers(getProjectRoots: () => string[]): void {
  const approved = loadApproved()
  const roots = (): string[] => [outRoot(), ...getProjectRoots()]

  ipcMain.handle('duduAde:pickCodeFile', async (): Promise<string | null> => {
    const result = await dialog.showOpenDialog({
      properties: ['openFile'],
      filters: [{ name: '코드 파일', extensions: CODE_FILE_EXTENSIONS }]
    })
    const path = result.canceled ? undefined : result.filePaths[0]
    if (!path || !isCodeFileName(path)) {
      return null
    }
    approved.add(path)
    try {
      writeFileSync(approvedFile(), JSON.stringify([...approved]))
    } catch {
      // Still readable for this run.
    }
    return path
  })

  ipcMain.handle('duduAde:readCodeFile', async (_event, path: unknown): Promise<CodeFileRead> => {
    if (!isReadableCodePath(path, { roots: roots(), approved })) {
      return { status: 'denied' }
    }
    // A link inside a project must not lead to a file outside it.
    const real = await realpath(path).catch(() => null)
    if (!real) {
      return { status: 'missing' }
    }
    if (real !== path && !isReadableCodePath(real, { roots: roots(), approved })) {
      return { status: 'denied' }
    }
    const info = await stat(real).catch(() => null)
    if (!info) {
      return { status: 'missing' }
    }
    if (info.size > MAX_BYTES) {
      return { status: 'too-large' }
    }
    return { status: 'ok', content: await readFile(real, 'utf8'), mtime: info.mtimeMs }
  })
}
