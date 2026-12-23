import { describe, expect, it } from 'vitest'
import { wordLines } from './voice-words'
import { bestKoreanVoice } from './speak-korean'

describe('wordLines', () => {
  it('keeps the latest words on two lines and never splits a word', () => {
    expect(wordLines('')).toEqual([])
    expect(wordLines('일정 정리해 줘')).toEqual(['일정 정리해 줘'])
    const lines = wordLines('오늘 아침에 말한 대로 앱 기획 터미널에 이번 주 일정을 모두 정리해 줘')
    expect(lines).toHaveLength(2)
    expect(lines.at(-1)?.endsWith('정리해 줘')).toBe(true)
    expect(lines.every((line) => line.length <= 17)).toBe(true)
  })
})

describe('bestKoreanVoice', () => {
  const voice = (name: string, lang = 'ko-KR') => ({ name, lang }) as SpeechSynthesisVoice
  it('takes the natural Yuna before the toy voices macOS lists first', () => {
    const names = ['Eddy (한국어(한국))', 'Yuna', 'Yuna (Premium)', 'Rocko (한국어(한국))'].map(
      (name) => voice(name)
    )
    expect(bestKoreanVoice(names)?.name).toBe('Yuna (Premium)')
    expect(bestKoreanVoice([voice('Eddy'), voice('유나')])?.name).toBe('유나')
    expect(bestKoreanVoice([voice('Samantha', 'en-US')])).toBeNull()
  })
})
