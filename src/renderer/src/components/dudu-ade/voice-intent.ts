export type VoiceIntent =
  | { type: 'status' }
  | { type: 'decisions' }
  | { type: 'open'; key: string }
  | { type: 'send'; key: string; text: string }
  | { type: 'task'; text: string }
  | { type: 'yes' }
  | { type: 'no' }
  | { type: 'unknown' }

const bare = (text: string): string => text.replace(/\s/g, '').toLowerCase()

/** What was said, matched to the open windows by name. The longest name wins, so "앱 기획" is not taken for "앱". */
export function voiceIntent(
  said: string,
  windows: readonly { key: string; name: string }[]
): VoiceIntent {
  const text = said.trim().replace(/[.?!]+$/, '')
  if (
    /^(응|어|네|예|그래|좋아|맞아|보내 ?줘|보내|시작해 ?줘|시작해|진행해 ?줘|진행해)$/.test(text)
  ) {
    return { type: 'yes' }
  }
  if (/^(아니|아니야|아니요|취소|취소해|그만|됐어|나중에)$/.test(text)) {
    return { type: 'no' }
  }
  const window = windows
    .filter(({ name }) => bare(name).length > 1 && bare(text).includes(bare(name)))
    .toSorted((a, b) => b.name.length - a.name.length)[0]
  if (!window) {
    if (/뭐 ?하|뭐 ?해|상황|현황|어디까지/.test(text)) {
      return { type: 'status' }
    }
    if (/결정|답할|답해야|기다리는/.test(text)) {
      return { type: 'decisions' }
    }
    return text.length > 5 && /(줘|해|하자|봐|할까|주세요)$/.test(text)
      ? { type: 'task', text }
      : { type: 'unknown' }
  }
  if (/(열어|보여|이동|가자)( ?줘)?$/.test(text)) {
    return { type: 'open', key: window.key }
  }
  const start = text.indexOf(window.name)
  const rest = (start === -1 ? text : text.slice(start + window.name.length))
    .replace(/^\s*(터미널|창|담당)?\s*(에게|한테|에다가|에다|에|쪽에)?\s*/, '')
    // "써 달라고 해 줘" passes on "써 줘".
    .replace(/달라고\s*(말해|전해|시켜|해)?\s*(줘)?$/, '줘')
    .replace(/(하)?라고\s*(말해|전해|시켜|해)?\s*(줘)?$/, (_all, ha: string | undefined) =>
      ha ? '해 줘' : ' 줘'
    )
    .trim()
  return rest.length > 1
    ? { type: 'send', key: window.key, text: rest }
    : { type: 'open', key: window.key }
}
