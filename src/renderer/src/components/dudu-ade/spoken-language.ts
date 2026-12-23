const ENGLISH =
  /\b(the|a|is|are|what|who|to|please|can|you|open|show|make|tell|ask|and|my|of|for|in|this|that|how|do|it)\b/gi

/** The language of what was heard, as the user would name it. Tells by the letters, so it needs a word or two. */
export function spokenLanguage(text: string): string | null {
  const count = (pattern: RegExp): number => text.match(pattern)?.length ?? 0
  const korean = count(/[가-힣]/g)
  const kana = count(/[ぁ-ヿ]/g)
  const han = count(/[一-鿿]/g)
  const latin = count(/[a-zÀ-ɏ]/gi)
  const other = count(/\p{L}/gu) - korean - kana - han - latin
  if (korean + kana + han + latin + other < 2) {
    return null
  }
  if (korean > 0) {
    // Names such as "Brain" alone do not make a sentence English.
    return latin > korean * 1.5 ? '한국어와 영어' : '한국어'
  }
  if (kana > 0) {
    return '일본어'
  }
  if (han > latin) {
    return '중국어'
  }
  return latin > other && !/[À-ɏ]/.test(text) && count(ENGLISH) > 0 ? '영어' : '외국어'
}
