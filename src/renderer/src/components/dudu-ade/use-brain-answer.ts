import { useRef, useState } from 'react'
import type { Answer } from './BrainAnswerCard'
import type { CollectedAsset } from './dudu-ade-store'

const SHOWN = 6

/** Questions to the files: what matches lights up at once, the answer follows when Claude has read it. */
export function useBrainAnswer(
  search: (text: string) => string[],
  byId: ReadonlyMap<string, CollectedAsset>,
  names: ReadonlyMap<string, string>
): {
  answer: Answer | null
  ask: (text: string) => Promise<void>
  show: (answer: Answer) => void
  close: () => void
} {
  const [answer, setAnswer] = useState<Answer | null>(null)
  const turn = useRef(0)
  const show = (next: Answer | null): void => {
    turn.current += 1
    setAnswer(next && { ...next, ids: next.ids.slice(0, SHOWN) })
  }
  const ask = async (question: string): Promise<void> => {
    const found = search(question)
    if (found.length === 0) {
      show({
        question,
        text: '관련된 자료를 찾지 못했습니다. 다른 낱말로 물어보세요',
        ids: [],
        thinking: false
      })
      return
    }
    show({ question, text: '', ids: found, thinking: true })
    const mine = turn.current
    const reply = await window.api.shell
      .duduAdeAskBrain?.({
        question,
        files: found.flatMap((id) => {
          const asset = byId.get(id)
          return asset ? [{ id, name: names.get(id) ?? '', path: asset.location }] : []
        })
      })
      .catch(() => null)
    if (mine !== turn.current) {
      return
    }
    const answered = reply && 'answer' in reply
    show({
      question,
      text: answered ? reply.answer : (reply?.error ?? '관련 자료를 찾았습니다'),
      ids: answered && reply.used.length > 0 ? reply.used : found,
      thinking: false
    })
  }
  return { answer, ask, show, close: () => show(null) }
}
