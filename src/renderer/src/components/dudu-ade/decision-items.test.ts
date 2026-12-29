import { describe, expect, it } from 'vitest'
import type { BoardTerminal } from './board-terminal-listing'
import { decisionItems } from './decision-items'
import type { BoardRelay } from './relay'
import type { BoardTerminalMeta } from './use-board-terminals'

const terminal = (key: string): BoardTerminal => ({ key, tabId: `t-${key}` }) as BoardTerminal
const meta = (status: string, unread = false): BoardTerminalMeta =>
  ({ status, tabName: null, tabFound: true, unread }) as BoardTerminalMeta

describe('decisionItems', () => {
  it('lists blocked windows most urgent first and skips ones still working', () => {
    const terminals = ['a', 'b', 'c', 'd', 'e'].map(terminal)
    const items = decisionItems(
      terminals,
      new Map([
        ['a', meta('done', true)],
        ['b', meta('failed')],
        ['c', meta('permission')],
        ['d', meta('working', true)],
        ['e', meta('active')]
      ]),
      {
        id: 'r',
        nodes: [
          { id: 'h', role: '지휘', cardKey: 'e', member: 'fable', conductor: true },
          { id: 'n1', role: '구현', member: 'opus' }
        ],
        edges: [],
        proposal: [{ node: 'n1', ask: 'x' }]
      } as unknown as BoardRelay
    )
    expect(items.map((item) => [item.cardKey, item.level])).toEqual([
      ['c', 'high'],
      ['e', 'high'],
      ['b', 'medium'],
      ['a', 'low']
    ])
  })
})

describe('decisionItems finished windows', () => {
  it('names the finished request and its result, falling back to the plain notice', () => {
    const items = decisionItems(
      [terminal('a'), terminal('b')],
      new Map([
        ['a', { ...meta('done', true), prompt: '로그인 버튼 고치기', reply: '버튼을 고쳤습니다' }],
        ['b', meta('done', true)]
      ]),
      undefined
    )
    expect(items.map((i) => [i.reason, i.detail])).toEqual([
      ['끝난 일: 로그인 버튼 고치기', '결과: 버튼을 고쳤습니다'],
      ['끝났습니다. 결과를 확인해 주세요', undefined]
    ])
  })
})
