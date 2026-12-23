import { expect, it } from 'vitest'
import { pinSpots } from './voice-pins'

const windows = (...names: string[]) => names.map((name) => ({ key: `k-${name}`, name }))

it('spreads pins over the water, keeps them in place and respects where the user put one', () => {
  const eight = pinSpots(windows('1', '2', '3', '4', '5', '6', '7', '8'), new Map(), {})
  expect(new Set([...eight.values()].map(({ x, y }) => `${x},${y}`)).size).toBe(8)
  const depths = [...eight.values()].map(({ y }) => y)
  expect(Math.max(...depths) - Math.min(...depths)).toBeGreaterThan(0.6)

  const fewer = pinSpots(windows('3', '9'), eight, {})
  expect(fewer.get('k-3')).toEqual(eight.get('k-3'))

  const put = pinSpots(windows('3'), eight, { 3: { x: 0.4, y: 0.5 } })
  expect(put.get('k-3')).toEqual({ x: 0.4, y: 0.5 })
})
