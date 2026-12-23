import type { BrainFiling } from '../../../../shared/dudu-ade-brain-topics'

export type Filed = Readonly<Record<string, BrainFiling>>

// A word most files share says nothing about which two belong together.
const COMMON_SHARE = 0.12

/** Finds files about the same thing: rare shared words count most, then a shared topic. */
export function relatedFinder(
  ids: readonly string[],
  filed: Filed
): (id: string, limit: number) => string[] {
  const known = ids.filter((id) => filed[id])
  const withWord = new Map<string, string[]>()
  for (const id of known) {
    for (const word of new Set(filed[id].words)) {
      const list = withWord.get(word)
      if (list) {
        list.push(id)
      } else {
        withWord.set(word, [id])
      }
    }
  }
  const most = Math.max(4, known.length * COMMON_SHARE)
  return (id, limit) => {
    const mine = filed[id]
    if (!mine) {
      return []
    }
    const scores = new Map<string, number>()
    for (const word of new Set(mine.words)) {
      const list = withWord.get(word) ?? []
      if (list.length <= most) {
        for (const other of list) {
          scores.set(other, (scores.get(other) ?? 0) + Math.log(1 + known.length / list.length))
        }
      }
    }
    scores.delete(id)
    return [...scores]
      .map(([other, score]): [string, number] => {
        const { topic, also } = filed[other]
        const near = topic === mine.topic || also.includes(mine.topic) || mine.also.includes(topic)
        return [other, score + (near ? 1.5 : 0)]
      })
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([other]) => other)
  }
}
