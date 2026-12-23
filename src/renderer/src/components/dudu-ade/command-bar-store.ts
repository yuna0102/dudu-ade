import { create } from 'zustand'

export type CommandFile = { name: string; path: string }

type CommandBarState = {
  open: boolean
  draft: string
  /** Files handed along from Brain; the windows get their paths. */
  files: CommandFile[]
  openBar: (draft?: string, files?: CommandFile[]) => void
  closeBar: () => void
}

/** The Cmd+N bar, opened from any screen. */
export const useCommandBar = create<CommandBarState>((set) => ({
  open: false,
  draft: '',
  files: [],
  openBar: (draft = '', files = []) => set({ open: true, draft, files }),
  closeBar: () => set({ open: false })
}))
