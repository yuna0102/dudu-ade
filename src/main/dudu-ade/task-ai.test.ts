import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ ipcMain: { handle: vi.fn() }, app: { getPath: () => '/tmp' } }))

import { meaningFrom, planFrom } from './task-ai'

const request = {
  task: '고쳐 줘',
  windows: [{ key: 'w', name: 'QA', folder: 'app', doing: '' }],
  members: [{ id: 'opus', good: '' }],
  handoffs: [{ path: '/h.md', name: 'h.md', mtime: 1 }]
}
const team = [{ role: '구현', member: 'opus', task: '고치기', why: '강함' }]

describe('planFrom', () => {
  it('keeps only windows, documents and members that exist', () => {
    expect(planFrom({ place: 'window', window: 1, handoff: 1, team }, request)).toMatchObject({
      place: 'window',
      windowKey: 'w',
      handoff: '/h.md'
    })
    expect(
      planFrom(
        { place: 'window', window: 9, handoff: 4, team: [...team, { ...team[0], member: 'x' }] },
        request
      )
    ).toMatchObject({ place: 'new', windowKey: null, handoff: null, team })
    expect(planFrom({ place: 'new', team: [] }, request)).toBeNull()
    expect(planFrom(null, request)).toBeNull()
  })
})

describe('meaningFrom', () => {
  it('turns a request for a window that is not there into a task', () => {
    expect(meaningFrom({ type: 'send', window: 1, text: '정리해 줘' }, ['w'])).toEqual({
      type: 'send',
      windowKey: 'w',
      text: '정리해 줘'
    })
    expect(meaningFrom({ type: 'send', window: 4, text: '정리해 줘' }, ['w']).type).toBe('task')
    expect(meaningFrom({ type: 'task', window: 0, text: '' }, []).type).toBe('unknown')
    expect(meaningFrom(null, []).type).toBe('unknown')
  })
})
