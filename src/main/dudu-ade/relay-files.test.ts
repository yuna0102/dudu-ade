import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ ipcMain: { handle: vi.fn() } }))

const repo = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'relay-files-'))
  execFileSync('git', ['init', '-q'], { cwd: dir })
  return dir
}

describe('relay files', () => {
  it('adds .dudu-relay/ to the local exclude once', async () => {
    const { excludeRelayDir } = await import('./relay-files')
    const dir = repo()
    await excludeRelayDir(dir)
    await excludeRelayDir(dir)
    const text = readFileSync(join(dir, '.git', 'info', 'exclude'), 'utf8')
    expect(text.match(/^\.dudu-relay\/$/gm)).toHaveLength(1)
  })

  it('links CLAUDE.md and GEMINI.md to AGENTS.md without touching what is there', async () => {
    const { linkSharedInstructions, sharedInstructionStatus, isRepoFolder } =
      await import('./relay-files')
    const dir = repo()
    writeFileSync(join(dir, 'CLAUDE.md'), '# 기존 규칙')
    expect(await sharedInstructionStatus(dir)).toEqual({
      agents: false,
      claude: { exists: true, imports: false },
      gemini: { exists: false, imports: false }
    })
    const status = await linkSharedInstructions(dir)
    expect(status).toEqual({
      agents: true,
      claude: { exists: true, imports: true },
      gemini: { exists: true, imports: true }
    })
    expect(readFileSync(join(dir, 'CLAUDE.md'), 'utf8')).toBe('# 기존 규칙\n\n@AGENTS.md\n')
    await linkSharedInstructions(dir)
    expect(readFileSync(join(dir, 'CLAUDE.md'), 'utf8')).toBe('# 기존 규칙\n\n@AGENTS.md\n')
    expect(isRepoFolder(dir)).toBe(true)
    expect(isRepoFolder(`${dir}/../x`)).toBe(false)
    expect(isRepoFolder(tmpdir())).toBe(false)
  })

  it('saves a shared file only when unchanged since read, and unlinks without touching the rest', async () => {
    const { readShared, writeShared, unlinkShared, linkSharedInstructions } =
      await import('./relay-files')
    const dir = repo()
    await linkSharedInstructions(dir)
    const read = await readShared(dir, 'AGENTS.md')
    expect(read.status).toBe('ok')
    const mtime = read.status === 'ok' ? read.mtime : 0
    expect((await writeShared(dir, 'AGENTS.md', '# 새 규칙\n', mtime)).status).toBe('ok')
    expect((await writeShared(dir, 'AGENTS.md', '# 덮어쓰기\n', mtime - 1000)).status).toBe(
      'conflict'
    )
    expect(readFileSync(join(dir, 'AGENTS.md'), 'utf8')).toBe('# 새 규칙\n')
    const status = await unlinkShared(dir, 'CLAUDE.md')
    expect(status.claude).toEqual({ exists: true, imports: false })
    expect(readFileSync(join(dir, 'CLAUDE.md'), 'utf8')).toBe('# Claude 전용 지침\n')
  })
})
