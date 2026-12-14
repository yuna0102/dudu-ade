import { describe, expect, it } from 'vitest'
import {
  layoutFileContent,
  layoutFileText,
  parseLayoutFile,
  seedOfBoard
} from './board-layout-boards'

const seed = (source: string, boardName: string): Record<string, unknown> => ({
  version: 2,
  source,
  boardName,
  cards: [],
  areas: [],
  links: []
})

describe('layout file with every board', () => {
  it('reads an old single-board file as the first board only', () => {
    const file = parseLayoutFile(JSON.stringify(seed('s1', '메인 보드')))
    expect(seedOfBoard(file, 'main', 'main')?.boardName).toBe('메인 보드')
    expect(seedOfBoard(file, 'other', 'main')).toBeNull()
  })

  it('saves the active board beside the others and keeps the first board at the top', () => {
    const old = parseLayoutFile(JSON.stringify(seed('s1', '메인 보드')))
    const text = layoutFileText(old, { id: 'b2', seed: seed('s2', '코드') }, ['main', 'b2'])
    const file = parseLayoutFile(text)
    expect(seedOfBoard(file, 'b2', 'main')?.boardName).toBe('코드')
    expect(seedOfBoard(file, 'main', 'main')?.boardName).toBe('메인 보드')
    const again = layoutFileText(file, { id: 'main', seed: seed('s3', '메인') }, ['main'])
    const parsed = parseLayoutFile(again)
    expect(parsed.main?.boardName).toBe('메인')
    expect(Object.keys(parsed.boards)).toEqual(['main'])
  })

  it('ignores save times when deciding whether anything changed', () => {
    const a = layoutFileText(parseLayoutFile(null), { id: 'x', seed: seed('t1', 'A') }, ['x'])
    const b = layoutFileText(parseLayoutFile(null), { id: 'x', seed: seed('t2', 'A') }, ['x'])
    expect(layoutFileContent(a)).toBe(layoutFileContent(b))
  })
})

describe('top level', () => {
  it('never takes a later board as the first board layout', () => {
    const text = layoutFileText(parseLayoutFile(null), { id: 'b2', seed: seed('s', '둘') }, [
      'main',
      'b2'
    ])
    expect(seedOfBoard(parseLayoutFile(text), 'main', 'main')).toBeNull()
  })
})
