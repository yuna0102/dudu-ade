import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: () => '/tmp' }, ipcMain: { handle: vi.fn() } }))

describe('skill summaries', () => {
  it('keeps only answers for asked skills with a known category', async () => {
    const { acceptSummaries } = await import('./skill-summaries')
    const got = acceptSummaries(
      {
        skills: [
          { name: 'a', summary: ' 영상·파일 내보내기 ', category: '영상' },
          { name: 'b', summary: 'x', category: '없는 분류' },
          { name: 'zz', summary: 'x', category: '기타' }
        ]
      },
      new Set(['a', 'b'])
    )
    expect(got).toEqual({ a: { summary: '영상, 파일 내보내기', category: '영상' } })
    expect(acceptSummaries(null, new Set(['a']))).toEqual({})
  })

  it('reads folded and quoted descriptions', async () => {
    const { frontmatterDescription } = await import('./agent-instructions')
    expect(frontmatterDescription('---\ndescription: "Use it."\n---')).toBe('Use it.')
    expect(frontmatterDescription('---\ndescription: >\n  first line\n  second\nname: x\n---')).toBe(
      'first line second'
    )
    expect(frontmatterDescription('---\nname: x\n---')).toBeUndefined()
  })
})
