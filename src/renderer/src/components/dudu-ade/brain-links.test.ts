import { describe, expect, it } from 'vitest'
import type { BrainFiling } from '../../../../shared/dudu-ade-brain-topics'
import { buildBrainTree, NO_BRAIN_EDITS } from './brain-folders'
import { buildGraph, graphAround } from './brain-graph'
import { relatedFinder } from './brain-links'
import { GraphForce, type Body } from './graph-force'
import type { CollectedAsset } from './dudu-ade-store-types'

const file = (topic: string, words: string[], also: string[] = []): BrainFiling => ({
  topic,
  also,
  words
})
const filed = {
  a: file('topic:앱/촬영', ['카메라', '춤']),
  b: file('topic:사업/견적', ['카메라'], ['topic:앱/촬영']),
  c: file('topic:사업/견적', ['가격']),
  d: file('', [])
}
const assets = ['a', 'b', 'c', 'd'].map(
  (id) =>
    ({ id, kind: 'markdown', location: '/same/x.md', source: {} }) as unknown as CollectedAsset
)
const topics = [
  { top: '앱', name: '촬영', about: '' },
  { top: '앱', name: '빈 주제', about: '' },
  { top: '사업', name: '견적', about: '' }
]

describe('brain links', () => {
  it('files by content, not by the folder the files share', () => {
    const tree = buildBrainTree(assets, NO_BRAIN_EDITS, { topics, filed })
    expect(Object.fromEntries(tree.folderOf)).toEqual({
      a: 'topic:앱/촬영',
      b: 'topic:사업/견적',
      c: 'topic:사업/견적',
      d: 'loose'
    })
    expect(tree.folders.map((folder) => folder.name)).toEqual([
      '사업',
      '견적',
      '앱',
      '촬영',
      '분류 안 함'
    ])
    const moved = buildBrainTree(
      assets,
      { ...NO_BRAIN_EDITS, placed: { c: 'topic:앱/촬영' }, removed: ['topic:사업/견적'] },
      { topics, filed }
    )
    expect(moved.folderOf.get('c')).toBe('topic:앱/촬영')
    expect(moved.folderOf.get('b')).toBe('topic:사업')
  })

  it('joins files that share a word, across topics', () => {
    const related = relatedFinder(['a', 'b', 'c', 'd'], filed)
    expect(related('a', 5)).toEqual(['b'])
    expect(related('d', 5)).toEqual([])
  })

  const graph = (patch = {}): ReturnType<typeof buildGraph> =>
    buildGraph(
      assets,
      new Map(assets.map(({ id }) => [id, `파일 ${id}`])),
      buildBrainTree(assets, NO_BRAIN_EDITS, { topics, filed }),
      filed,
      relatedFinder(['a', 'b', 'c', 'd'], filed),
      {
        search: '',
        tags: false,
        attachments: true,
        orphans: true,
        topics: true,
        colors: true,
        ...patch
      }
    )

  it('ties files to their topics, to other topics and to each other', () => {
    const { nodes, links } = graph()
    expect(nodes.map((node) => node.id)).toEqual(
      expect.arrayContaining(['a', 'b', 'c', 'd', 'topic:앱/촬영', 'topic:사업'])
    )
    const tied = links.map((pair) => pair.join(' '))
    expect(tied).toContain('a b')
    expect(tied).toContain('b topic:앱/촬영')
    expect(tied).toContain('topic:사업 topic:사업/견적')
    expect(links.flat()).not.toContain('d')
    expect(graphAround({ nodes, links }, 'c').nodes.map((node) => node.id)).toEqual([
      'c',
      'topic:사업/견적'
    ])
  })

  it('filters by words and hides what stands alone', () => {
    expect(graph({ orphans: false }).nodes.some((node) => node.id === 'd')).toBe(false)
    expect(graph({ search: '#가격', topics: false }).nodes.map((node) => node.id)).toEqual(['c'])
    const tagged = graph({ tags: true, topics: false })
    expect(tagged.nodes.filter((node) => node.kind === 'tag').map((n) => n.name)).toEqual([
      '#카메라'
    ])
  })

  it('settles linked dots nearer than loose ones and then rests', () => {
    const body = (x: number, y: number): Body => ({ x, y, vx: 0, vy: 0, held: false })
    const bodies = [body(0, 0), body(900, 10), body(-500, 700)]
    const force = new GraphForce(bodies, [[0, 1]], {
      center: 0.5,
      repel: 10,
      link: 1,
      distance: 250
    })
    let steps = 0
    while (force.step() && steps < 1000) {
      steps += 1
    }
    expect(steps).toBeLessThan(400)
    const gap = (a: Body, b: Body): number => Math.hypot(a.x - b.x, a.y - b.y)
    expect(gap(bodies[0], bodies[1])).toBeLessThan(gap(bodies[0], bodies[2]) * 1.2)
    expect(bodies.every(({ x, y }) => Number.isFinite(x + y))).toBe(true)
  })
})
