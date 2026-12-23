import { describe, expect, it } from 'vitest'
import { spokenLanguage } from './spoken-language'

describe('spokenLanguage', () => {
  it.each([
    ['앱 소개 페이지 만들어 줘', '한국어'],
    ['Brain에서 가격표 찾아 줘', '한국어'],
    ['landing page copy review 해 줘', '한국어와 영어'],
    ['What is everyone working on', '영어'],
    ['今日の予定を教えてください', '일본어'],
    ['请帮我整理文件', '중국어'],
    ['Où est la réunion', '외국어'],
    ['', null]
  ])('%s', (text, language) => {
    expect(spokenLanguage(text)).toBe(language)
  })
})
