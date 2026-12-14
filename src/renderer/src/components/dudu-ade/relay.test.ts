import { describe, expect, it } from 'vitest'
import {
  conductorPrompt,
  parseNext,
  relayTick,
  reportPrompt,
  workerPrompt,
  type BoardRelay
} from './relay'
import { liveSubagents, relayFlowNodes } from './relay-flow-layout'

const relay: BoardRelay = {
  id: 'r1',
  goal: '로그인 화면 추가',
  worktreeId: 'w',
  worktreePath: '/repo',
  fromKey: 'k',
  where: 'app, main',
  conductor: 'fable',
  members: ['opus', 'gemini', 'codex'],
  confirmEach: false,
  steps: [
    {
      id: 'a',
      file: '.dudu-relay/r1/1-탐색.md',
      member: 'gemini',
      role: '탐색',
      ask: '찾아 주세요',
      batch: 0,
      state: 'done'
    },
    {
      id: 'b',
      file: '.dudu-relay/r1/2-화면.md',
      member: 'opus',
      role: '화면',
      ask: '화면',
      batch: 1,
      state: 'running'
    },
    {
      id: 'c',
      file: '.dudu-relay/r1/3-테스트.md',
      member: 'codex',
      role: '테스트',
      ask: '테스트',
      batch: 1,
      state: 'done'
    }
  ],
  planMtime: 0
}

describe('relay', () => {
  it('tells the conductor who it may use, how to hand work out and run things at once', () => {
    const text = conductorPrompt(relay)
    expect(text).toContain('- gemini: Gemini')
    expect(text).not.toContain('- haiku')
    expect(text).toContain('.dudu-relay/r1/next.json')
    expect(text).toContain('{"parallel":')
  })

  it('points a worker at earlier batches and names its peers', () => {
    const text = workerPrompt(relay, 1)
    expect(text).toContain('.dudu-relay/r1/1-탐색.md 중 필요한 것')
    expect(text).toContain('동시에 일하는 담당: 테스트(Codex)')
    expect(text).toContain('.dudu-relay/r1/2-화면.md 에 정리해')
    expect(reportPrompt(relay, 1)).toContain(
      '화면(Claude opus) .dudu-relay/r1/2-화면.md, 테스트(Codex)'
    )
  })

  it('accepts one step, a parallel batch, or done, and only allowed members', () => {
    expect(
      parseNext('{"member":"opus","role":"구현","ask":"해 주세요","pause":true}', relay.members)
    ).toEqual([
      {
        member: 'opus',
        role: '구현',
        ask: '해 주세요',
        reason: undefined,
        pause: true,
        reuse: undefined
      }
    ])
    const both = parseNext(
      '{"parallel":[{"member":"opus","role":"a","ask":"x"},{"member":"codex","role":"b","ask":"y"}]}',
      relay.members
    )
    expect(Array.isArray(both) && both.map((ask) => ask.member)).toEqual(['opus', 'codex'])
    expect(
      parseNext(
        '{"parallel":[{"member":"opus","role":"a","ask":"x"},{"member":"haiku","role":"b","ask":"y"}]}',
        relay.members
      )
    ).toBeNull()
    expect(
      parseNext(
        `{"parallel":${JSON.stringify(Array.from({ length: 5 }, () => ({ member: 'opus', role: 'a', ask: 'x' })))}}`,
        relay.members
      )
    ).toBeNull()
    expect(parseNext('{"member":"opus; rm -rf","role":"x","ask":"y"}', relay.members)).toBeNull()
    expect(parseNext('not json', relay.members)).toBeNull()
    expect(parseNext('{"done":true,"summary":"끝"}', relay.members)).toEqual({ done: '끝' })
  })

  it('finishes a step only after it was seen working and went quiet', () => {
    expect(relayTick({ state: 'running' }, 'active')).toBeNull()
    expect(relayTick({ state: 'running' }, 'working')).toBe('seen')
    expect(relayTick({ state: 'seen' }, 'permission')).toBeNull()
    expect(relayTick({ state: 'seen' }, 'done')).toBe('done')
    expect(relayTick({ state: 'done' }, 'done')).toBeNull()
  })

  it('draws goal, conductor and one column per batch, wired column to column, with the user edits on top', () => {
    const { nodes, edges } = relayFlowNodes(relay)
    expect(nodes.map((node) => node.id)).toEqual(['goal', 'conductor', 'a', 'b', 'c'])
    expect(edges).toEqual([
      ['goal', 'conductor'],
      ['conductor', 'a'],
      ['a', 'b'],
      ['a', 'c']
    ])
    const edited = relayFlowNodes({
      ...relay,
      layout: { b: { x: 500, y: 300 } },
      links: { add: [['goal', 'c']], hide: [['a', 'b']] },
      icons: { a: 'search' }
    })
    expect(edited.nodes.find((n) => n.id === 'b')).toMatchObject({ x: 500, y: 300 })
    expect(edited.nodes.find((n) => n.id === 'a')?.icon).toBe('search')
    expect(edited.edges).toContainEqual(['goal', 'c'])
    expect(edited.edges).not.toContainEqual(['a', 'b'])
  })

  it('hangs live sub-agents under their node and drops quiet ones', () => {
    const sub = (id: string, lastAt: number) => ({
      paneKey: 'p',
      subagent: { id, description: id },
      repo: '/r',
      repoName: 'r',
      branch: 'main',
      files: [],
      lastAt
    })
    const live = liveSubagents(
      [sub('old', 0), sub('new', 95_000), sub('mid', 50_000)],
      'p',
      100_000
    )
    expect(live.map((a) => a.subagent?.id)).toEqual(['new', 'mid'])
    const { subs } = relayFlowNodes(relay, (node) => (node.id === 'b' ? live : []))
    expect(subs.map((s) => s.parent)).toEqual(['b', 'b'])
  })

  it('ends the flow with outside tools, linked from the nodes that used them', () => {
    const { nodes, edges } = relayFlowNodes(relay, () => [], [
      { tool: 'github', title: 'GitHub', sub: 'PR #7 CI 검사 중', live: true, from: ['b'] }
    ])
    expect(nodes.at(-1)).toMatchObject({ id: 'tool:github', kind: 'tool', live: true })
    expect(edges).toContainEqual(['b', 'tool:github'])
    expect(edges).not.toContainEqual(['c', 'tool:github'])
  })
})
