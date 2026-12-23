import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ ipcMain: { handle: vi.fn() } }))

import { digestOf, filingFrom, topicsFrom } from './brain-topics'

describe('brain topics', () => {
  it('reads what a document is about without its markup', () => {
    const html = digestOf(
      '/a/b.html',
      '<title>가격 비교</title><style>.x{color:red}</style><h1>부스 가격</h1><p>세 곳 &amp; 조건</p>'
    )
    expect(html.title).toBe('가격 비교')
    expect(html.gist).toContain('부스 가격')
    expect(html.gist).toContain('세 곳 & 조건')
    expect(html.gist).not.toContain('color')
    const md = digestOf(
      '/a/b.md',
      '---\ndescription: 약관 초안\n---\n# 이용 약관\n본문입니다\n## 환불'
    )
    expect(md).toEqual({ title: '이용 약관', gist: '약관 초안 / 환불 / 본문입니다' })
  })

  it('keeps only topics and files that exist', () => {
    const topics = topicsFrom({
      groups: [
        { name: '앱/웹', hubs: [{ name: '촬영', about: '카메라' }, { name: '' }] },
        { name: '사업', hubs: [{ name: '견적', about: '' }] }
      ]
    })
    expect(topics.map((topic) => `${topic.top}>${topic.name}`)).toEqual(['앱 웹>촬영', '사업>견적'])
    const files = [
      { id: 'a', name: 'a', path: '/a' },
      { id: 'b', name: 'b', path: '/b' }
    ]
    expect(
      filingFrom(
        {
          files: [
            { file: 1, topic: 1, also: [1, 2, 9], words: ['카메라', ''] },
            { file: 2, topic: 0, also: [], words: [] },
            { file: 7, topic: 1, also: [], words: [] }
          ]
        },
        files,
        topics
      )
    ).toEqual({
      a: { topic: 'topic:앱 웹/촬영', also: ['topic:사업/견적'], words: ['카메라'] },
      b: { topic: '', also: [], words: [] }
    })
    expect(topicsFrom(null)).toEqual([])
    expect(filingFrom('no', files, topics)).toEqual({})
  })
})
