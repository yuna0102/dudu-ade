import { create } from 'zustand'
import { readPersistedJson, writePersistedJsonSoon } from './dudu-ade-persistence'

const KEY = 'dudu-ade:inbox-dismissed'
const MAX = 300

type Dismissed = { keys: string[]; dismiss: (key: string) => void }

/** Inbox items the user marked as seen, kept across restarts so a handled item does not come back. */
export const useDismissed = create<Dismissed>((set, get) => ({
  keys: readPersistedJson<string[]>(KEY, [], Array.isArray),
  dismiss: (key) => {
    const keys = [...get().keys.filter((k) => k !== key), key].slice(-MAX)
    writePersistedJsonSoon(KEY, keys, 0)
    set({ keys })
  }
}))
