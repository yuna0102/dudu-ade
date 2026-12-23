import { describe, expect, it } from 'vitest'
import { withCardName } from './board-card-name'
import { adoptByName, recordIdentities } from './board-identity'
import { emptyBoardLayout, type BoardLayout } from './board-layout-state'

const board: BoardLayout = {
  ...emptyBoardLayout(),
  cards: { a: { x: 5, y: 0, w: 1, h: 1, placed: true }, b: { x: 0, y: 0, w: 1, h: 1 } },
  names: { a: '앱 기획' }
}

describe('a name the user gives a card', () => {
  it('survives the desk table and generated titles', () => {
    const renamed = withCardName(board, 'a', '기획 2')
    const next = recordIdentities(renamed, [{ key: 'a', name: '앱 기획', fromDesk: true }], 1, {
      a: '다른 이름'
    })
    expect(next.names?.a).toBe('기획 2')
  })

  it('follows the window to a new key, which is still found by its role', () => {
    const next = adoptByName(
      withCardName(board, 'a', '기획 2'),
      [{ key: 'new', name: '앱 기획' }],
      1
    )
    expect(next.cards.new.x).toBe(5)
    expect(next.names).toEqual({ new: '기획 2' })
    expect(next.roles).toEqual({ new: '앱 기획' })
  })

  it('gives the role name back when cleared, however often it was renamed', () => {
    const twice = withCardName(withCardName(board, 'a', '하나'), 'a', '둘')
    const cleared = withCardName(twice, 'a', undefined)
    expect(cleared.names?.a).toBe('앱 기획')
    expect(cleared.roles).toEqual({})
  })

  it('leaves a board without the card alone', () => {
    expect(withCardName(board, 'gone', 'x')).toBe(board)
  })
})
