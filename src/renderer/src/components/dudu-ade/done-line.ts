const SHORT = 14
const MAX = 110

/** Splits a finished window's last message into what it got done, in a sentence, and the rest. */
export function doneLine(note: string | undefined): { done: string; rest: string } {
  const plain = (note ?? '')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*\*|__|`|^#+\s*|(^|\s)#{1,6}(?=\s)/g, '$1')
    .replace(/\s+/g, ' ')
    .replace(/^[-*>]\s+/, '')
    .trim()
  const sentences = plain.split(/(?<=[.!?])\s+/)
  let done = sentences.shift() ?? ''
  // "네." or "완료했습니다." alone says nothing about what was done.
  while (done.length < SHORT && sentences.length > 0) {
    done = `${done} ${sentences.shift()}`
  }
  return {
    done: done.length > MAX ? `${done.slice(0, MAX - 1)}…` : done,
    rest: sentences.join(' ')
  }
}
