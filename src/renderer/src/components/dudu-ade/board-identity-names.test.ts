import { describe, expect, it } from 'vitest'
import { recordIdentities } from './board-identity'
import { emptyBoardLayout } from './board-layout-state'

describe('window names across boards', () => {
  const board = (names?: Record<string, string>) => ({
    ...emptyBoardLayout('새 보드', false),
    cards: { k1: { x: 0, y: 0, w: 10, h: 10 } },
    ...(names ? { names } : {})
  })
  it('takes the role name another board has instead of the shared tab name', () => {
    const next = recordIdentities(board(), [{ key: 'k1', name: 'Loopit product' }], 1, {
      k1: '앱 기획'
    })
    expect(next.names).toEqual({ k1: '앱 기획' })
  })
  it('fixes a board that already recorded the tab name, but keeps a name the board set itself', () => {
    const fixed = recordIdentities(
      board({ k1: 'Loopit product' }),
      [{ key: 'k1', name: 'Loopit product' }],
      1,
      { k1: '앱 기획' }
    )
    expect(fixed.names).toEqual({ k1: '앱 기획' })
    const kept = recordIdentities(
      board({ k1: '내 이름' }),
      [{ key: 'k1', name: 'Loopit product' }],
      1,
      { k1: '앱 기획' }
    )
    expect(kept.names).toEqual({ k1: '내 이름' })
  })
  it('replaces a generic Terminal N name when a real renamed title arrives', () => {
    const renamed = recordIdentities(
      board({ k1: 'Terminal 11' }),
      [{ key: 'k1', name: '탐색 에이전트' }],
      1
    )
    expect(renamed.names).toEqual({ k1: '탐색 에이전트' })
    const unchanged = recordIdentities(renamed, [{ key: 'k1', name: '임시 제목' }], 1)
    expect(unchanged.names).toEqual({ k1: '탐색 에이전트' })
  })
})
