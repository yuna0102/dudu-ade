const GOOD = [
  /(premium|프리미엄)/i,
  /(enhanced|고품질|향상)/i,
  /siri/i,
  /^(yuna|유나|suhyun|수현|jian|지안|minsu|민수)/i,
  /google/i
]
/** macOS lists these novelty voices first, and they are what a page gets when it asks only for Korean. */
const TOY = /^(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)/i

export function bestKoreanVoice(
  voices: readonly SpeechSynthesisVoice[]
): SpeechSynthesisVoice | null {
  const rank = ({ name }: SpeechSynthesisVoice): number => {
    const good = GOOD.findIndex((pattern) => pattern.test(name))
    return (good === -1 ? GOOD.length : good) + (TOY.test(name) ? 10 : 0)
  }
  return (
    voices.filter(({ lang }) => /^ko/i.test(lang)).toSorted((a, b) => rank(a) - rank(b))[0] ?? null
  )
}

/** Reads an answer aloud; `onWord` runs as each word starts. */
export function speakKorean(text: string, onWord: () => void): void {
  if (!('speechSynthesis' in window)) {
    return
  }
  const { speechSynthesis } = window
  speechSynthesis.cancel()
  // Quotation marks and brackets are read out or make it stumble.
  const words = new SpeechSynthesisUtterance(text.replace(/["“”'‘’()[\]]/g, ' '))
  words.lang = 'ko-KR'
  words.voice = bestKoreanVoice(speechSynthesis.getVoices())
  words.rate = 1.05
  words.onboundary = onWord
  speechSynthesis.speak(words)
}
