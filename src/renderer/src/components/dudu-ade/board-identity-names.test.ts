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
})
