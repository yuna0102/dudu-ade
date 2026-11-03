import { describe, expect, it } from 'vitest'
import {
  BOARD_MAX_ZOOM,
  TERMINAL_CARD_SIZE,
  findFreeSlot,
  fitViewportToCards,
  zoomViewportAt
} from './board-layout-state'

describe('board layout', () => {
  it('keeps the point under the cursor fixed while zooming and clamps zoom', () => {
    const next = zoomViewportAt({ x: 100, y: 50, zoom: 1 }, 2, { x: 300, y: 250 })
    expect(next).toEqual({ x: -100, y: -150, zoom: 2 })
    expect(zoomViewportAt({ x: 0, y: 0, zoom: 1 }, 99, { x: 0, y: 0 }).zoom).toBe(BOARD_MAX_ZOOM)
  })

  it('places a new card in the first slot that overlaps nothing', () => {
    const first = findFreeSlot([], TERMINAL_CARD_SIZE)
    expect(first).toMatchObject({ x: 0, y: 0 })
    const second = findFreeSlot([first], TERMINAL_CARD_SIZE)
    expect(second.x).toBeGreaterThan(first.x + first.w)
    expect(second.y).toBe(0)
  })

  it('fits all cards into the screen without zooming past 100%', () => {
    const viewport = fitViewportToCards(
      [
        { x: 0, y: 0, w: 640, h: 400 },
        { x: 2000, y: 1000, w: 640, h: 400 }
      ],
      { width: 1000, height: 800 }
    )
    expect(viewport?.zoom).toBeLessThan(1)
    expect(fitViewportToCards([{ x: 0, y: 0, w: 100, h: 100 }], { width: 1000, height: 800 })?.zoom).toBe(1)
  })
})
