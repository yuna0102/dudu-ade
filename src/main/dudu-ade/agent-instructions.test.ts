import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ ipcMain: { handle: vi.fn() } }))

import { listInstructionFiles, listSkillFiles } from './agent-instructions'

const home = mkdtempSync(join(tmpdir(), 'agent-instr-'))
afterAll(() => rmSync(home, { recursive: true, force: true }))

describe('agent instructions', () => {
  it('lists home files, project root and role folders, and groups them by agent', async () => {
    const desk = join(home, 'desk')
    mkdirSync(join(desk, 'QA'), { recursive: true })
    writeFileSync(join(desk, 'CLAUDE.md'), '# desk')
    writeFileSync(join(desk, 'AGENTS.md'), '# common')
    writeFileSync(join(desk, 'QA', 'CLAUDE.md'), '# qa')
    const files = await listInstructionFiles([desk], home)
    const byLabel = Object.fromEntries(files.map((f) => [f.label, f]))
    expect(byLabel['desk CLAUDE.md'].group).toBe('common')
    expect(byLabel['desk AGENTS.md'].group).toBe('common')
    expect(byLabel['desk/QA CLAUDE.md'].group).toBe('claude')
    expect(byLabel['Codex 전역 지침'].exists).toBe(false)
  })

  it('never lists a personal account folder', async () => {
    const privateRoot = join(home, '.claude-personal', 'p')
    mkdirSync(privateRoot, { recursive: true })
    writeFileSync(join(privateRoot, 'CLAUDE.md'), '# private')
    const files = await listInstructionFiles([privateRoot], home)
    expect(files.some((f) => f.path.includes('.claude-personal'))).toBe(false)
  })

  it('reads skill descriptions from SKILL.md frontmatter across Claude and Antigravity folders', async () => {
    mkdirSync(join(home, '.claude', 'skills', 'demo'), { recursive: true })
    writeFileSync(
      join(home, '.claude', 'skills', 'demo', 'SKILL.md'),
      '---\nname: demo\ndescription: 시험용\n---\n'
    )
    mkdirSync(join(home, '.gemini', 'config', 'skills', 'agy-only'), { recursive: true })
    writeFileSync(
      join(home, '.gemini', 'config', 'skills', 'agy-only', 'SKILL.md'),
      '---\nname: agy-only\ndescription: Antigravity 전용 스킬\n---\n'
    )
    const workspace = join(home, 'ws')
    mkdirSync(join(workspace, '.agents', 'skills', 'demo'), { recursive: true })
    writeFileSync(
      join(workspace, '.agents', 'skills', 'demo', 'SKILL.md'),
      '---\nname: demo\ndescription: 중복 이름은 건너뜀\n---\n'
    )
    mkdirSync(join(workspace, '.agents', 'skills', 'ws-skill'), { recursive: true })
    writeFileSync(
      join(workspace, '.agents', 'skills', 'ws-skill', 'SKILL.md'),
      '---\nname: ws-skill\ndescription: 프로젝트 공유 스킬\n---\n'
    )
    const skills = await listSkillFiles(home, [workspace])
    expect(skills).toEqual([
      expect.objectContaining({ label: 'agy-only', description: 'Antigravity 전용 스킬' }),
      expect.objectContaining({ label: 'demo', description: '시험용' }),
      expect.objectContaining({ label: 'ws-skill', description: '프로젝트 공유 스킬' })
    ])
  })
})
