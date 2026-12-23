import { useEffect, useRef, type RefObject } from 'react'
import { useAppStore } from '@/store'
import { dispatchDictationControl } from '../dictation/dictation-control-events'
import { registerDictationComposerTarget } from '../dictation/dictation-insertion-target'
import { useDictationMeter } from '../dictation/dictation-meter-store'

const SILENCE_MS = 1_600

export type Listening = {
  /** Voice input is switched on in Settings. */
  enabled: boolean
  listening: boolean
  /** The microphone is open; what is said from now on is heard. */
  ready: boolean
  finishing: boolean
  level: number
  partial: string
  start: () => void
  stop: () => void
}

/** Speech from the app's own dictation, handed over as one sentence once the user stops talking. */
export function useListening(
  root: RefObject<HTMLElement | null>,
  onHeard: (text: string) => void
): Listening {
  const state = useAppStore((s) => s.dictationState)
  const partial = useAppStore((s) => s.partialTranscript).trim()
  const enabled = useAppStore((s) => s.settings?.voice?.enabled === true)
  const { level, isSpeaking } = useDictationMeter()
  const heard = useRef('')
  const mine = useRef(false)
  const done = useRef(onHeard)
  done.current = onHeard
  useEffect(() => {
    const element = root.current
    return element
      ? registerDictationComposerTarget(element, (text) => {
          heard.current += text
        })
      : undefined
  }, [root])
  useEffect(() => {
    if (state !== 'idle' || !mine.current) {
      return
    }
    // The last words are inserted right around the switch to idle.
    const timer = setTimeout(() => {
      mine.current = false
      const text = heard.current.trim()
      heard.current = ''
      done.current(text)
    }, 120)
    return () => clearTimeout(timer)
  }, [state])
  const listening = state === 'starting' || state === 'listening'
  useEffect(() => {
    if (state !== 'listening' || isSpeaking || !partial || !mine.current) {
      return
    }
    const timer = setTimeout(() => dispatchDictationControl('stop'), SILENCE_MS)
    return () => clearTimeout(timer)
  }, [state, isSpeaking, partial])
  useEffect(
    () => () => {
      if (mine.current) {
        mine.current = false
        dispatchDictationControl('stop')
      }
    },
    []
  )
  return {
    enabled,
    listening,
    ready: state === 'listening',
    finishing: state === 'stopping',
    level: listening ? level : 0,
    partial,
    start: () => {
      root.current?.focus()
      heard.current = ''
      dispatchDictationControl('start')
      mine.current = true
    },
    stop: () => dispatchDictationControl('stop')
  }
}
