import { describe, expect, it } from 'vitest'
import type { BoardLink } from './board-layout-state'
import { fitsSlot, templateRelay } from './board-template-relay'
import { templatePlan } from './board-templates'
import { nodeOutputs } from './node-outputs'
import {
  parseNext,
  processPrompt,
  reportPrompt,
  validRelay,
  workerPrompt,
  type BoardRelay
} from './relay'
import { relayFlowNodes } from './relay-flow-layout'
import {
  autoRelation,
  columnsOf,
  relayEdges,
  relayRelations,
  relayTick,
  statusLine
} from './relay-process'

const relay: BoardRelay = {
  id: 'r1',
  goal: '알림 끄기 추가',
  worktreeId: 'w',
  worktreePath: '/repo',
  where: 'app, dev',
  nodes: [
    { id: 'h', role: '지휘', cardKey: 'kh', member: 'fable', conductor: true },
    { id: 'dev', role: '구현', cardKey: 'kd', member: 'opus', scope: '화면과 로직' },
    { id: 'qa', role: 'QA 점검', cardKey: 'kq', member: 'gemini' },
    { id: 'cr', role: '최종 검수', member: 'codex' }
  ],
  edges: [
    ['h', 'dev'],
    ['h', 'qa'],
    ['dev', 'cr']
  ],
  confirmEach: false,
  planMtime: 0,
  batch: 0
}

describe('relay process', () => {
  it('drops relays saved before nodes existed', () => {
    expect(validRelay({ id: 'old', steps: [] } as unknown as BoardRelay)).toBeUndefined()
    expect(validRelay(relay)).toBe(relay)
  })

  it('gives every line a relation from the roles', () => {
    expect(autoRelation(relay.nodes[0], relay.nodes[1]).label).toBe('지시')
    expect(autoRelation(relay.nodes[2], relay.nodes[1]).label).toBe('권장 목록 반영')
    expect(autoRelation(relay.nodes[1], relay.nodes[3]).label).toBe('PR 전 검수')
  })

  it('shows a board arrow between two node terminals as a flow line, with its own rule', () => {
    const links: BoardLink[] = [
      { id: 'l', from: 'kq', to: 'kd', label: '반영', rule: '고쳐 주세요' }
    ]
    expect(relayEdges(relay, links)).toContainEqual(['qa', 'dev'])
    const qaDev = relayRelations(relay, links).find((r) => r.from === 'qa')
    expect(qaDev).toMatchObject({ label: '반영', rule: '고쳐 주세요', auto: false })
    expect(relayRelations(relay, []).every((r) => r.auto)).toBe(true)
  })

  it('reads columns left to right from the head', () => {
    const columns = columnsOf(relay, relay.edges).map((c) => c.map((n) => n.id))
    expect(columns).toEqual([['h'], ['dev', 'qa'], ['cr']])
    const { nodes, edges } = relayFlowNodes(relay, relay.edges)
    expect(nodes).toHaveLength(4)
    expect(edges).toHaveLength(3)
  })

  it('tells the head its nodes, terminals, relations and the protocol', () => {
    const text = processPrompt(relay, (n) => `${n.role} 창`, relayRelations(relay, []))
    expect(text).toContain('- dev: 구현, 구현 창. 맡는 범위: 화면과 로직')
    expect(text).toContain('구현 -> 최종 검수 (PR 전 검수)')
    expect(text).toContain('.dudu-relay/r1/next.json')
    expect(text).not.toContain('- h:')
  })

  it('accepts only worker node ids from next.json', () => {
    const workers = ['dev', 'qa', 'cr']
    expect(parseNext('{"node":"dev","ask":"만들어 주세요"}', workers)).toEqual([
      { node: 'dev', ask: '만들어 주세요', reason: undefined, pause: false }
    ])
    expect(parseNext('{"node":"h","ask":"x"}', workers)).toBeNull()
    expect(
      parseNext('{"parallel":[{"node":"dev","ask":"a"},{"node":"qa","ask":"b"}]}', workers)
    ).toHaveLength(2)
    expect(parseNext('{"done":true,"summary":"끝"}', workers)).toEqual({ done: '끝' })
    expect(parseNext('nope', workers)).toBeNull()
  })

  it('gives a worker its ask, earlier results and its relations', () => {
    const run: BoardRelay = {
      ...relay,
      nodes: relay.nodes.map((n) =>
        n.id === 'qa'
          ? { ...n, batch: 1, file: '.dudu-relay/r1/1-QA-점검.md', state: 'done' as const }
          : n.id === 'cr'
            ? { ...n, batch: 2, ask: '검수해 주세요', file: '.dudu-relay/r1/2-최종-검수.md' }
            : n
      )
    }
    const cr = run.nodes[3]
    const text = workerPrompt(run, cr, relayRelations(run, []))
    expect(text).toContain('요청: 검수해 주세요')
    expect(text).toContain('앞 단계 결과: .dudu-relay/r1/1-QA-점검.md')
    expect(text).toContain('구현 -> 최종 검수')
    expect(reportPrompt(run, 1)).toContain('QA 점검 .dudu-relay/r1/1-QA-점검.md')
  })

  it('says in one line what a node is doing', () => {
    expect(statusLine({ cardKey: undefined }, undefined)).toBe('터미널을 고르거나 새로 여세요')
    expect(statusLine({ cardKey: 'k', state: 'running', ask: '만들기' }, 'working')).toBe(
      '진행 중: 만들기'
    )
    expect(statusLine({ cardKey: 'k', state: 'waiting' }, undefined)).toBe('확인 기다리는 중')
    expect(statusLine({ cardKey: 'k' }, undefined)).toBe('대기: 다음 지시를 기다립니다')
  })

  it('marks a running node done after it worked and went quiet', () => {
    expect(relayTick({ state: 'running' }, 'working')).toBe('seen')
    expect(relayTick({ state: 'seen' }, 'working')).toBeNull()
    expect(relayTick({ state: 'seen' }, 'done')).toBe('done')
  })
})

describe('node outputs', () => {
  it('lists the result, collected assets, then edited code without relay files', () => {
    const outputs = nodeOutputs({
      resultPath: '/repo/.dudu-relay/r1/1-구현.md',
      assets: [
        {
          id: 'a1',
          kind: 'image',
          location: '/repo/shot.png',
          firstSeenAt: 1,
          lastSeenAt: 1,
          source: {
            terminalTitle: null,
            worktreeId: 'w',
            worktreePath: '/repo',
            branch: 'dev',
            tabId: 't',
            leafId: 'l'
          }
        }
      ],
      activity: [
        {
          paneKey: 'p',
          subagent: null,
          repo: '/repo',
          repoName: 'app',
          branch: 'dev',
          files: [
            { path: '/repo/src/Toggle.tsx', at: 2 },
            { path: '/repo/.dudu-relay/r1/next.json', at: 3 },
            { path: '/repo/shot.png', at: 4 }
          ],
          lastAt: 4
        }
      ],
      paneKey: 'p'
    })
    expect(outputs.map((o) => [o.kind, o.name])).toEqual([
      ['markdown', '1-구현.md'],
      ['image', 'shot.png'],
      ['code', 'Toggle.tsx']
    ])
  })
})

describe('template relay', () => {
  it('adds a head window and turns the filled places into a process', () => {
    const plan = templatePlan('code')
    const slots = plan.slots ?? []
    expect(slots.map((s) => [s.role, s.key])).toEqual([
      ['구현', '구현'],
      ['테스트', '테스트'],
      ['코드 리뷰', '코드 리뷰'],
      ['지휘', '헤드']
    ])
    const made = templateRelay(
      'code',
      slots,
      [{ key: 'k1' }, { tabId: 't2' }, {}, { key: 'kh' }],
      'w'
    )
    expect(made?.nodes.map((n) => [n.role, n.cardKey, n.pendingTab, !!n.conductor])).toEqual([
      ['구현', 'k1', undefined, false],
      ['테스트', undefined, 't2', false],
      ['코드 리뷰', undefined, undefined, false],
      ['지휘', 'kh', undefined, true]
    ])
    expect(made?.edges).toHaveLength(5)
    // A renamed role keeps its lines because the place's key stays.
    const renamed = slots.map((s) => (s.key === '구현' ? { ...s, role: '프론트 구현' } : s))
    const again = templateRelay('code', renamed, [], 'w')
    expect(again?.nodes[0].role).toBe('프론트 구현')
    expect(again?.edges).toHaveLength(5)
    expect(fitsSlot('APP_dev', { role: '구현', key: '구현' })).toBe(true)
    expect(fitsSlot('QA 2', { role: '테스트', key: '테스트' })).toBe(true)
    expect(fitsSlot('Law', { role: '구현', key: '구현' })).toBe(false)
    expect(templateRelay('docs', templatePlan('docs').slots ?? [], [], 'w')).toBeUndefined()
  })
})
