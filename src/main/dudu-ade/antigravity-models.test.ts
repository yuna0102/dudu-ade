import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ ipcMain: { handle: vi.fn() } }))

import { parseAgyModelOptions, readAntigravityDefaultModel } from './antigravity-models'
import { parseHeadlessJsonOutput } from './claude-headless'

const home = mkdtempSync(join(tmpdir(), 'agy-models-'))
afterAll(() => rmSync(home, { recursive: true, force: true }))

describe('antigravity models and headless json', () => {
  it('parses tab-delimited agy models output with Korean hints', () => {
    const output = [
      'ID\tLABEL',
      'gemini-4-neon\tGemini 4 Neon',
      'gemini-3.7-flash\tGemini 3.7 Flash',
      'flash_lite\tGemini Flash Lite'
    ].join('\n')
    expect(parseAgyModelOptions(output)).toEqual([
      { id: 'gemini-4-neon', label: 'Gemini 4 Neon', hint: '깊은 추론, 교차 리뷰' },
      { id: 'gemini-3.7-flash', label: 'Gemini 3.7 Flash', hint: '빠른 탐색, 일반 작업' },
      { id: 'flash_lite', label: 'Gemini Flash Lite', hint: '가벼운 반복, 요약' }
    ])
  })

  it('reads configured default model from ~/.gemini/antigravity-cli/settings.json', async () => {
    mkdirSync(join(home, '.gemini', 'antigravity-cli'), { recursive: true })
    writeFileSync(
      join(home, '.gemini', 'antigravity-cli', 'settings.json'),
      JSON.stringify({ model: 'gemini-4-neon' })
    )
    expect(await readAntigravityDefaultModel(home)).toBe('gemini-4-neon')
  })

  it('parses structured JSON from both Claude and Antigravity print envelopes and rejects error envelopes', () => {
    expect(parseHeadlessJsonOutput('{"structured_output":{"name":"코드 보드"}}')).toEqual({
      name: '코드 보드'
    })
    expect(
      parseHeadlessJsonOutput(
        'I1214 server log noise\n{"status":"SUCCESS","response":"```json\\n{\\"name\\":\\"기획 보드\\"}\\n```"}\n'
      )
    ).toEqual({ name: '기획 보드' })
    expect(() => parseHeadlessJsonOutput('{"is_error":true,"result":"rate limited"}')).toThrow(
      'rate limited'
    )
    expect(() => parseHeadlessJsonOutput('{"status":"ERROR","error":"auth failed"}')).toThrow(
      'auth failed'
    )
    expect(() => parseHeadlessJsonOutput('{"result":"no json here"}')).toThrow()
  })
})
