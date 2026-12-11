import { describe, expect, it, vi } from 'vitest'

vi.mock('./BoardTerminalCard', () => ({ boardTerminalTitle: () => '' }))

describe('live window list', () => {
  it('uses role names, falls back to titles, and tells apart windows that share a name', async () => {
    const { liveWindowList } = await import('./use-board-slot-fill')
    const list = liveWindowList([
      { key: 'a', name: '구현', title: 'claude', model: 'opus' },
      { key: 'b', name: null, title: 'zsh', model: null },
      { key: 'c', name: '제품', title: '기획 문서', model: null },
      { key: 'd', name: '제품', title: '리뷰', model: null }
    ])
    expect([...list.map((w) => w.name)].sort()).toEqual(
      ['구현', 'zsh', '제품 (기획 문서)', '제품 (리뷰)'].sort()
    )
  })
})
