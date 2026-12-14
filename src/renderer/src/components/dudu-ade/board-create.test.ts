import { describe, expect, it } from 'vitest'
import {
  defaultChoices,
  planWithPlaceholders,
  uniqueWindowName,
  usableChoices
} from './board-create'
import { templatePlan } from './board-templates'

describe('new board window places', () => {
  const slots = templatePlan('code').slots ?? []

  it('picks an open window whose name is the role, else suggests a new terminal', () => {
    const choices = defaultChoices(slots, [{ key: 'k1', name: '테스트', model: 'opus' }], 'wt')
    expect(choices[0]).toMatchObject({
      mode: 'new',
      agent: 'claude',
      model: 'opus',
      worktreeId: 'wt'
    })
    expect(choices[1]).toEqual({ mode: 'live', key: 'k1' })
    expect(choices[2]).toMatchObject({ mode: 'new', agent: 'codex', model: '' })
  })

  it('names a new window by its role without taking a name in use', () => {
    expect(uniqueWindowName('구현', new Set())).toBe('구현')
    expect(uniqueWindowName('구현', new Set(['구현', '구현 2']))).toBe('구현 3')
  })

  it('marks only the places left empty', () => {
    const plan = templatePlan('code')
    const marked = planWithPlaceholders(plan, [
      { mode: 'empty' },
      { mode: 'live', key: 'k' },
      { mode: 'empty' }
    ])
    expect(marked.pieces.length - plan.pieces.length).toBe(2)
    expect(marked.pieces.at(-1)?.note.text).toContain('코드 리뷰')
  })
})

describe('usable choices', () => {
  it('empties closed, repeated and workspace-less places', () => {
    const fresh = {
      mode: 'new' as const,
      agent: 'claude' as const,
      model: '',
      worktreeId: '',
      prompt: ''
    }
    expect(
      usableChoices(
        [
          { mode: 'live', key: 'a' },
          { mode: 'live', key: 'a' },
          { mode: 'live', key: 'gone' },
          fresh
        ],
        new Set(['a'])
      ).map((c) => c.mode)
    ).toEqual(['live', 'empty', 'empty', 'empty'])
  })
})
