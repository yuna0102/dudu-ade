import { describe, expect, it } from 'vitest'
import { filterSkills, firstSentence } from './SkillList'

const file = (label: string, description: string) => ({
  path: `/s/${label}/SKILL.md`,
  group: 'skill' as const,
  label,
  exists: true,
  description
})

describe('skill list', () => {
  it('finds skills by name, Korean summary or description, every word', () => {
    const files = [
      file('remotion-render', 'Export a Remotion video'),
      file('insta-post', 'Instagram')
    ]
    const summaries = {
      'remotion-render': { summary: '영상 파일로 내보내기', category: '영상' as const }
    }
    expect(filterSkills(files, summaries, '영상').map((f) => f.label)).toEqual(['remotion-render'])
    expect(filterSkills(files, summaries, 'instagram').map((f) => f.label)).toEqual(['insta-post'])
    expect(filterSkills(files, summaries, 'remotion 내보내기')).toHaveLength(1)
    expect(filterSkills(files, summaries, '')).toHaveLength(2)
  })

  it('keeps only the first sentence of a long description', () => {
    expect(firstSentence('Use for code. Also more.')).toBe('Use for code.')
  })
})
