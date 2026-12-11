/** Categories the skills menu groups by, in display order; the model picks one per skill. */
export const SKILL_CATEGORIES = [
  '업무 절차',
  '글쓰기와 문서',
  '디자인',
  '영상',
  '코드와 개발',
  '도구와 자동화',
  '기타'
] as const

export type SkillCategory = (typeof SKILL_CATEGORIES)[number]

export type SkillSummary = { summary: string; category: SkillCategory }

export const SKILL_SUMMARY_SCHEMA = {
  type: 'object',
  properties: {
    skills: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          summary: { type: 'string' },
          category: { type: 'string', enum: [...SKILL_CATEGORIES] }
        },
        required: ['name', 'summary', 'category']
      }
    }
  },
  required: ['skills']
} as const
