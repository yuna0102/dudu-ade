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

  it('says what a finished window did instead of only that it finished', () => {
    const note = '숙소 후보 5곳을 비교표로 정리했습니다. 추천은 1번입니다.'
    const [item] = decisionItems(
      [terminal('a')],
      new Map([['a', { ...meta('done', true), note }]]),
      undefined
    )
    expect(item.reason).toBe('완료: 숙소 후보 5곳을 비교표로 정리했습니다.')
    expect(item.detail).toBe('추천은 1번입니다.')
  })
})
