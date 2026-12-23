import { describe, expect, it } from 'vitest'
import { folderNameFor, planLocally, suggestTeam } from './task-plan'
import { RELAY_ROSTER } from './relay'
import { voiceIntent } from './voice-intent'

const windows = [
  { key: 'a', name: '앱 기획', folder: 'app', doing: '스플래시 화면 시안 정리' },
  { key: 'b', name: 'QA', folder: 'app', doing: '결제 흐름 점검' }
]
const doc = { path: '/out/HANDOFF_앱 기획.md', name: 'HANDOFF_앱 기획.md', mtime: 1 }

describe('planLocally', () => {
  it('sends related work to the window that knows it, with its handoff document', () => {
    const plan = planLocally('스플래시 화면을 고쳐 줘', windows, [doc])
    expect([plan.place, plan.windowKey, plan.handoff]).toEqual(['window', 'a', doc.path])
  })

  it('opens new windows for unrelated or fresh work', () => {
    expect(planLocally('겨울 여행지를 조사해 줘', windows, [doc]).place).toBe('new')
    expect(planLocally('스플래시 화면을 새로 만들어 줘', windows, []).place).toBe('new')
    expect(planLocally('새 프로젝트로 블로그 만들어 줘', windows, []).place).toBe('folder')
    expect(folderNameFor('겨울 여행지를 조사해 줘')).toBe('겨울 여행지')
  })

  it('has every piece of work checked by another company, using only known members', () => {
    const company = (id: string): string | undefined => RELAY_ROSTER.find((m) => m.id === id)?.agent
    for (const task of ['로그인 오류 고쳐 줘', '앱 소개 페이지를 새로 만들어 줘']) {
      const team = suggestTeam(task)
      expect(company(team.at(-1)!.member)).not.toBe(company(team.at(-2)!.member))
      expect(team.every((entry) => company(entry.member))).toBe(true)
    }
    expect(suggestTeam('파일 이름 바꿔 줘')).toHaveLength(1)
  })
})

describe('voiceIntent', () => {
  it('tells status, decisions, windows and new work apart', () => {
    expect(voiceIntent('지금 다들 뭐 하고 있어?', windows)).toEqual({ type: 'status' })
    expect(voiceIntent('결정할 거 있으면 알려 줘', windows)).toEqual({ type: 'decisions' })
    expect(voiceIntent('앱기획 열어 줘', windows)).toEqual({ type: 'open', key: 'a' })
    expect(voiceIntent('QA에 결제부터 확인하라고 해', windows)).toEqual({
      type: 'send',
      key: 'b',
      text: '결제부터 확인해 줘'
    })
    expect(voiceIntent('여행지 비용 비교해 줘', windows)).toEqual({
      type: 'task',
      text: '여행지 비용 비교해 줘'
    })
    expect(voiceIntent('응', windows)).toEqual({ type: 'yes' })
    expect(voiceIntent('음', windows)).toEqual({ type: 'unknown' })
  })
})
