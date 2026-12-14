import { describe, expect, it } from 'vitest'
import { buildTemplateBoard } from './board-templates'
import { syncBoardTerminals } from './board-sync'

describe('template boards and running windows', () => {
  it('files only the windows placed on the board and drops leftover areas', () => {
    const board = buildTemplateBoard('docs', '문서')
    const areas = board.categories.length
    const withLeftover = {
      ...board,
      categories: [
        ...board.categories,
        { id: 'old', name: 'Loopit product', color: '#000000', anchor: { x: 0, y: 0 } }
      ]
    }
    const result = syncBoardTerminals(withLeftover, [
      { key: 'elsewhere', categoryName: 'Loopit product' },
      { key: 'other', categoryName: 'stagecut' }
    ])
    expect(result?.categories?.length).toBe(areas)
    expect(Object.keys(result?.categoryOf ?? {})).not.toContain('elsewhere')
  })
})
