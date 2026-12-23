import { describe, expect, it } from 'vitest'
import { voiceIntent } from './voice-intent'

const WINDOWS = [
  { key: 'a', name: '앱' },
  { key: 'b', name: '앱 기획' },
  { key: 'c', name: '서버' }
]
const hear = (text: string): unknown => voiceIntent(text, WINDOWS)

describe('voiceIntent', () => {
  it('passes on what was asked, in the form a window can act on', () => {
    expect(hear('서버에 사진 속도 먼저 끝내라고 해')).toMatchObject({ type: 'send', key: 'c' })
    expect(hear('앱 기획에 영어로도 한 줄 써 달라고 해 줘')).toEqual({
      type: 'send',
      key: 'b',
      text: '영어로도 한 줄 써 줘'
    })
    expect(hear('서버한테 테스트 돌려 줘')).toEqual({
      type: 'send',
      key: 'c',
      text: '테스트 돌려 줘'
    })
  })

  it('opens, reports, answers and starts new work', () => {
    expect(hear('앱 기획 열어 줘')).toEqual({ type: 'open', key: 'b' })
    expect(hear('지금 다들 뭐 하고 있어?')).toEqual({ type: 'status' })
    expect(hear('결정할 거 있으면 알려 줘')).toEqual({ type: 'decisions' })
    expect(hear('응')).toEqual({ type: 'yes' })
    expect(hear('취소')).toEqual({ type: 'no' })
    expect(hear('소개 페이지 새로 만들어 줘')).toMatchObject({ type: 'task' })
    expect(hear('음')).toEqual({ type: 'unknown' })
  })
})
