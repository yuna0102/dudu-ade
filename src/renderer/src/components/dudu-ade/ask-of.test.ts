import { describe, expect, it } from 'vitest'
import { agentNote } from './agent-note'
import { askOf } from './ask-of'

describe('askOf', () => {
  it('finds the question a window stopped on', () => {
    expect(askOf('시안 두 개를 만들었습니다.\n\n**A와 B 중 어느 쪽으로 할까요?**')).toBe(
      'A와 B 중 어느 쪽으로 할까요?'
    )
    expect(askOf('다 됐습니다.\n\n색을 골라 주세요')).toBe('색을 골라 주세요')
  })
  it('does not take a report, or a question answered further up, for one', () => {
    expect(askOf('왜 느렸을까요? 캐시 때문입니다.\n\n고쳤고 시험을 통과했습니다.')).toBeNull()
    expect(askOf('끝났습니다.\n\n```\nok?\n```')).toBeNull()
    expect(askOf(undefined)).toBeNull()
  })
})

describe('agentNote', () => {
  it('shows the question with its choices, else the command that waits for permission', () => {
    const interactivePrompt = JSON.stringify({
      questions: [{ question: '어느 시안?', options: [{ label: 'A' }, { label: 'B' }] }]
    })
    expect(agentNote({ interactivePrompt, prompt: 'x' }, 'permission')).toBe('어느 시안? (A / B)')
    expect(agentNote({ toolName: 'Bash', toolInput: 'git\npush' }, 'permission')).toBe(
      'Bash 실행을 허락할까요? git push'
    )
    expect(agentNote({ prompt: '화면 고치기', toolName: 'Edit' }, 'working')).toBe('화면 고치기')
  })
})
