import { describe, expect, it } from 'vitest'
import { emptyBoardLayout } from './board-layout-state'
import { parseBoardSetup, setupPlan } from './board-setup'

const board = {
  name: '기획',
  kind: 'design' as const,
  workspace: '/w',
  windows: { 헤드: { name: '기획 지휘', agent: 'claude' as const } }
}

describe('board setup', () => {
  it('takes only a complete request', () => {
    expect(parseBoardSetup(JSON.stringify({ id: '1', boards: [board] }))?.boards).toHaveLength(1)
    expect(parseBoardSetup(null)).toBeNull()
    expect(parseBoardSetup('{"id":"1"}')).toBeNull()
    const odd = { ...board, windows: { 헤드: { name: 'x', agent: 'rm' } } }
    expect(parseBoardSetup(JSON.stringify({ id: '1', boards: [odd] }))).toBeNull()
  })

  it('renames windows without breaking the process and keeps the pages shown before', () => {
    const old = emptyBoardLayout('기획', false)
    old.notes['note:1'] = { kind: 'web', url: 'https://docs.google.com/x', items: [] }
    old.notes['note:2'] = { kind: 'web', url: 'http://localhost:5173', items: [] }
    const plan = setupPlan(board, [], old)
    expect(plan.slots?.find((slot) => slot.key === '헤드')?.role).toBe('기획 지휘')
    const pages = plan.pieces.flatMap(({ note }) => (note.kind === 'web' ? [note.url] : []))
    expect(pages.filter((url) => url === 'https://docs.google.com/x')).toHaveLength(1)
  })
})
