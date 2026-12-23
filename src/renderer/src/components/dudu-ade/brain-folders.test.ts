import { describe, expect, it } from 'vitest'
import { autoFolder, buildBrainTree, NO_BRAIN_EDITS, searchBrain } from './brain-folders'
import type { CollectedAsset } from './dudu-ade-store-types'

const asset = (id: string, location: string, kind = 'markdown'): CollectedAsset =>
  ({ id, kind, location, source: { terminalTitle: '⠂ 기획' } }) as CollectedAsset

const files = [
  asset('a', '/Users/x/projects/_out/app/1201-splash-v3/index.md'),
  asset('b', '/Users/x/projects/_out/app/지난작업/1105-map/map.md'),
  asset('c', '/Users/x/projects/_out/law/1202-terms/terms.md'),
  asset('d', 'https://claude.ai/artifact/x', 'artifact-link'),
  asset('e', '/Users/x/projects/repo/docs/a.md')
]

describe('brain folders', () => {
  it('reads project and work from the path, whether or not the work was archived', () => {
    expect(files.map(autoFolder)).toEqual([
      { top: 'app', sub: 'splash v3' },
      { top: 'app', sub: 'map' },
      { top: 'law', sub: 'terms' },
      { top: '아티팩트', sub: '기획' },
      { top: '코드와 문서', sub: 'repo' }
    ])
  })

  it('keeps every file reachable through renames, moves and deletions', () => {
    const tree = buildBrainTree(files, {
      custom: [
        { id: 'c1', name: '회의', parentId: null },
        { id: 'c2', name: '주간', parentId: 'c1' }
      ],
      names: { 'auto:law': '법률' },
      removed: ['auto:app/map', 'auto:아티팩트'],
      placed: { a: 'c2', c: 'gone' }
    })
    expect(tree.folders.find((f) => f.id === 'auto:law')?.name).toBe('법률')
    expect(Object.fromEntries(tree.folderOf)).toEqual({
      a: 'c2',
      b: 'auto:app',
      c: 'auto:law',
      d: 'loose',
      e: 'auto:코드와 문서'
    })
    expect(tree.counts.get('c1')).toBe(1)
    expect(tree.folders.some((f) => f.id === 'loose')).toBe(true)
  })

  it('finds files by what the question names, ignoring particles', () => {
    const list = [
      { id: '1', text: 'app splash v3 스플래시 시안', at: 1 },
      { id: '2', text: '스플래시 결정', at: 5 },
      { id: '3', text: '약관', at: 9 }
    ]
    expect(searchBrain('스플래시는 어디 있지?', list, 5).map((f) => f.id)).toEqual(['2', '1'])
    expect(searchBrain('그거 어디', list, 5)).toEqual([])
    expect(buildBrainTree([], NO_BRAIN_EDITS).folders).toEqual([])
  })
})
