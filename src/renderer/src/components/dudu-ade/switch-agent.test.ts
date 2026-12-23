import { expect, it } from 'vitest'
import { takeOverCard } from './switch-agent'

it('gives the new window the place, name, lines and relay part of the old one', () => {
  const at = { x: 10, y: 20, w: 300, h: 200 }
  const next = takeOverCard(
    {
      cards: { a: at, b: { ...at, x: 900 } },
      names: { a: '기획' },
      links: [{ id: 'l', from: 'a', to: 'b', label: '' }],
      relay: {
        id: 'r',
        nodes: [{ id: 'n', role: '기획', member: 'opus', cardKey: 'a' }],
        edges: []
      }
    } as never,
    'a',
    'new',
    '기획'
  )
  expect(next.cards?.new).toEqual(at)
  expect(next.cards?.a.x).toBe(370)
  expect(next.names).toEqual({ a: '기획 (이전)', new: '기획' })
  expect(next.links?.[0]).toMatchObject({ from: 'new', to: 'b' })
  expect(next.relay?.nodes[0].cardKey).toBe('new')
})
