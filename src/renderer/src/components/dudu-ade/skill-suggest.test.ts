import { describe, expect, it } from 'vitest'
import { suggestSkills } from './skill-suggest'

const skills = [
  {
    name: 'dudu-writing',
    description: '사용자에게 보이는 문서, 보고서, UI 문구를 한국어로 쓰거나 다듬기 전에 읽는다'
  },
  {
    name: 'dudu-design',
    description: '이미지, 아티팩트, HTML 페이지, 웹사이트를 만들 때 기본 디자인 시스템'
  },
  { name: 'remotion-render', description: 'Export a Remotion video' }
]

describe('suggestSkills', () => {
  it('ranks skills by shared words and skips the ones in use', () => {
    expect(
      suggestSkills('설정 화면 문구를 다듬고 보고서를 써 주세요', skills).map((s) => s.name)
    ).toEqual(['dudu-writing'])
    expect(suggestSkills('랜딩 웹사이트 디자인 시안', skills).map((s) => s.name)).toEqual([
      'dudu-design'
    ])
    expect(suggestSkills('웹사이트 디자인', skills, ['dudu-design'])).toEqual([])
    expect(suggestSkills('render the video', skills).map((s) => s.name)).toEqual([
      'remotion-render'
    ])
  })
})
