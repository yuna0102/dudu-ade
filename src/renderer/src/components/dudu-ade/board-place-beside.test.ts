import { describe, expect, it } from 'vitest'
import { emptyBoardLayout, overlaps, type BoardLayout } from './board-layout-state'
import { placeBeside } from './board-place-beside'
import { windowBeside } from './task-plan'

const card = (x: number, y: number) => ({ x, y, w: 640, h: 400 })
const category = (id: string) => ({ id, name: id, color: '#fff', anchor: { x: 0, y: 0 } })
const board: BoardLayout = {
  ...emptyBoardLayout(),
  cards: { a: card(0, 0), a2: card(0, 432), other: card(3000, 0), gone: card(672, 0) },
  categories: [category('A'), category('B'), category('new')],
  categoryOf: { a: 'A', a2: 'A', other: 'B', fresh: 'new' }
}
const running = new Set(['a', 'a2', 'other', 'fresh'])

describe('placeBeside', () => {
  it('takes the closest free spot, in the same area, over a closed window', () => {
    const placed = placeBeside(board, 'fresh', 'a2', running)!
    expect(placed.cards!.fresh).toMatchObject({ x: 0, y: 864 })
    expect(placed.categoryOf!.fresh).toBe('A')
    expect(placed.categories!.map((entry) => entry.id)).toEqual(['A', 'B'])
    expect(placeBeside(board, 'fresh', 'gone', running)).toBeNull()
  })

  it('stays out of other areas and off every card', () => {
    const tight = { ...board, cards: { ...board.cards, other: card(0, 880) } }
    const spot = placeBeside(tight, 'fresh', 'a2', running)!.cards!.fresh
    for (const key of ['a', 'a2', 'other']) {
      expect(overlaps(tight.cards[key], spot)).toBe(false)
    }
    expect(spot.x).not.toBe(0)
  })
})

describe('windowBeside', () => {
  const windows = [
    { key: 'w1::t::l', name: '앱 기획', folder: 'app', doing: '스플래시 화면 시안 정리' },
    { key: 'w2::t::l', name: 'QA', folder: 'app', doing: '결제 흐름 점검' }
  ]
  it('picks the most alike work, then the same workspace, else nothing', () => {
    expect(windowBeside('결제 버튼을 새로 만들어 줘', windows, 'w1')).toBe('w2::t::l')
    expect(windowBeside('겨울 여행지를 알려 줘', windows, 'w1')).toBe('w1::t::l')
    expect(windowBeside('겨울 여행지를 알려 줘', windows, 'w9')).toBeNull()
  })
})
