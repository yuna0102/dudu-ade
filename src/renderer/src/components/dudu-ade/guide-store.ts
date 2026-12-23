import type { LucideIcon } from 'lucide-react'
import { create } from 'zustand'
import type { DuduAdePanel } from './dudu-ade-store-types'
import { readPersistedJson, writePersistedJsonSoon } from './dudu-ade-persistence'

export type GuideStep = {
  title: string
  text: string
  /** The screen this step is on. */
  panel?: DuduAdePanel
  /** What to point at. Without it, or when it is not on screen now, the card stands in the middle. */
  at?: string
  /** Pressed in turn when the step opens, for something behind a tab. */
  press?: string[]
}
export type GuideChapter = {
  id: string
  icon: LucideIcon
  title: string
  about: string
  steps: GuideStep[]
}

const KEY = 'dudu-ade:guide-read:v1'
const FIRST = 'start'

type GuideState = {
  /** Chapters followed to the end or closed; the first one opens by itself once. */
  read: string[]
  bookOpen: boolean
  at: { chapter: string; step: number } | null
  openBook: () => void
  closeBook: () => void
  start: (chapter: string) => void
  go: (step: number) => void
  leave: () => void
}

const read = readPersistedJson<string[]>(KEY, [], Array.isArray)

export const useGuide = create<GuideState>((set, get) => ({
  read,
  bookOpen: false,
  at: read.includes(FIRST) ? null : { chapter: FIRST, step: 0 },
  openBook: () => set({ bookOpen: true, at: null }),
  closeBook: () => set({ bookOpen: false }),
  start: (chapter) => set({ bookOpen: false, at: { chapter, step: 0 } }),
  go: (step) => set((state) => (state.at ? { at: { ...state.at, step } } : {})),
  leave: () => {
    const chapter = get().at?.chapter
    const seen = chapter ? [...new Set([...get().read, chapter])] : get().read
    writePersistedJsonSoon(KEY, seen, 0)
    set({ at: null, read: seen })
  }
}))
