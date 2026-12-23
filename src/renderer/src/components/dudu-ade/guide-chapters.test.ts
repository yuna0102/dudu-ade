import { describe, expect, it } from 'vitest'
import { CHAPTERS } from './guide-chapters'
import { cardPlace } from './GuideTour'

describe('guide', () => {
  it('has short steps, each chapter once', () => {
    expect(new Set(CHAPTERS.map((chapter) => chapter.id)).size).toBe(CHAPTERS.length)
    for (const { steps } of CHAPTERS) {
      expect(steps.length).toBeGreaterThan(1)
      expect(steps.length).toBeLessThanOrEqual(5)
      for (const step of steps) {
        expect(step.text.length).toBeLessThan(110)
      }
    }
  })

  it('keeps the card on screen and off the element where there is room', () => {
    const view = { w: 1280, h: 800 }
    for (const box of [
      { x: 1200, y: 4, w: 70, h: 24 },
      { x: 10, y: 760, w: 30, h: 30 },
      { x: 960, y: 40, w: 320, h: 720 },
      { x: 0, y: 0, w: 1280, h: 800 }
    ]) {
      const { left, top } = cardPlace(box, view)
      expect(left).toBeGreaterThanOrEqual(8)
      expect(top).toBeGreaterThanOrEqual(8)
      expect(left + 340).toBeLessThanOrEqual(view.w)
      expect(top + 210).toBeLessThanOrEqual(view.h)
      if (box.w < 1280) {
        const apart =
          left >= box.x + box.w || left + 340 <= box.x || top >= box.y + box.h || top + 210 <= box.y
        expect(apart).toBe(true)
      }
    }
  })
})
