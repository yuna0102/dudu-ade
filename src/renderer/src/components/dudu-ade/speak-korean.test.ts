import { describe, expect, it } from 'vitest'
import { bestKoreanVoice } from './speak-korean'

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
