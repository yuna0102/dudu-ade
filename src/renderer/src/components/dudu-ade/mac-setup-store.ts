import { create } from 'zustand'
import { readPersistedJson, writePersistedJsonSoon } from './dudu-ade-persistence'

const KEY = 'dudu-ade:mac-setup:v1'

/** `host`: work runs here. `client`: shows another Mac's work. `single`: this is the only Mac. */
export type MacRole = 'host' | 'client' | 'single'

type MacSetup = {
  open: boolean
  role: MacRole | null
  setRole: (role: MacRole | null) => void
  show: () => void
  close: () => void
}

const saved = readPersistedJson<string>(KEY, '', (raw) => typeof raw === 'string')

/** The set-up guide opens by itself the first time the app runs on a Mac, and from the Mac menu later. */
export const useMacSetup = create<MacSetup>((set, get) => ({
  open: saved === '',
  role: (['host', 'client', 'single'] as const).find((role) => role === saved) ?? null,
  setRole: (role) => set({ role }),
  show: () => set({ open: true }),
  close: () => {
    writePersistedJsonSoon(KEY, get().role ?? 'later', 0)
    set({ open: false })
  }
}))
