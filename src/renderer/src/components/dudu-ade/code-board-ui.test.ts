import { describe, expect, it, vi } from 'vitest'
import type { AgentActivity, GitGraphCommit } from '../../../../shared/dudu-ade-code-board'
import { buildAgentGraph } from './agent-graph-model'
import { layoutGitGraph } from './git-graph-layout'

vi.mock('./dudu-ade-store', () => ({ useDuduAdeStore: () => [] }))

const commit = (hash: string, parents: string[]): GitGraphCommit => ({
  hash,
  parents,
  refs: [],
  subject: hash,
  author: 'a',
  at: 0
})
const act = (paneKey: string, sub: string | null, lastAt: number): AgentActivity => ({
  paneKey,
  subagent: sub ? { id: sub, description: `하위 ${sub}` } : null,
  repo: '/r/app',
  repoName: 'app',
  branch: 'feat/a',
  files: [{ path: 'src/a.ts', at: lastAt }],
  lastAt
})

describe('git graph lanes', () => {
  it('puts a side branch in its own lane and joins it at the merge', () => {
    // m merges f into d; f and d both come from base.
    const { rows, lanes } = layoutGitGraph([
      commit('m', ['d', 'f']),
      commit('f', ['b']),
      commit('d', ['b']),
      commit('b', [])
    ])
    expect(lanes).toBe(2)
    expect(rows.map((r) => r.lane)).toEqual([0, 1, 0, 0])
    expect(rows[0].edges).toEqual([
      { from: 0, to: 0 },
      { from: 0, to: 1 }
    ])
    // d's lane passes by f; f's line runs down its own lane and joins at b.
    expect(rows[1].edges).toEqual([
      { from: 0, to: 0 },
      { from: 1, to: 1 }
    ])
    expect(rows[2].edges).toEqual([
      { from: 0, to: 0 },
      { from: 1, to: 0 }
    ])
  })
})

describe('agent graph', () => {
  const windows = [
    {
      key: 'k1',
      paneKey: 'p1',
      label: '구현',
      model: 'opus',
      bucket: 'working' as const,
      at: { x: 0, y: 0 }
    },
    {
      key: 'k2',
      paneKey: 'p2',
      label: '리뷰',
      model: 'opus',
      bucket: 'attention' as const,
      at: { x: 700, y: 0 }
    },
    {
      key: 'k3',
      paneKey: 'p3',
      label: '같은 자리',
      model: null,
      bucket: 'waiting' as const,
      at: { x: 20, y: 10 }
    }
  ]
  it('keeps the board arrangement without overlaps, adds busy sub-agents and links', () => {
    const now = 10_000_000
    const graph = buildAgentGraph({
      windows,
      links: [
        { from: 'k1', to: 'k2', label: '리뷰 요청' },
        { from: 'k1', to: 'gone' }
      ],
      liveFlows: [{ from: 'k2', to: 'k1' }],
      activity: [
        act('p1', null, now - 1000),
        act('p1', 's1', now - 1000),
        act('p1', 'old', now - 3_600_000)
      ],
      now
    })
    const main = graph.nodes.filter((n) => !n.sub)
    const spots = new Set(main.map((n) => `${n.x},${n.y}`))
    expect(spots.size).toBe(3)
    expect(graph.nodes.filter((n) => n.sub).map((n) => n.label)).toEqual(['하위 s1'])
    expect(graph.edges).toEqual([
      { from: 'k1', to: 'k1#s1', kind: 'spawn', live: false },
      { from: 'k1', to: 'k2', label: '리뷰 요청', kind: 'link', live: true }
    ])
  })
})

describe('activity band', () => {
  it('picks the window own group and counts busy sub-agents', async () => {
    const { windowActivity } = await import('./BoardActivityBand')
    const now = 10_000_000
    const result = windowActivity(
      [act('p1', 's1', now - 1000), act('p1', null, now - 5000), act('p2', null, now)],
      'p1',
      now
    )
    expect(result.main?.subagent).toBeNull()
    expect(result.busySubagents).toBe(1)
  })
})
