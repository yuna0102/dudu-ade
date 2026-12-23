import { create } from 'zustand'
import { newBoardId } from './board-layout-state'
import { NO_BRAIN_EDITS, type BrainEdits, type BrainSorting } from './brain-folders'
import { readPersistedJson, writePersistedJsonSoon } from './dudu-ade-persistence'

const KEY = 'dudu-ade:brain-edits:v1'
const SORTING_KEY = 'dudu-ade:brain-sorting:v1'

const isEdits = (value: unknown): boolean => {
  const edits = value as Partial<BrainEdits> | null
  return (
    Array.isArray(edits?.custom) &&
    Array.isArray(edits.removed) &&
    typeof edits.names === 'object' &&
    typeof edits.placed === 'object'
  )
}

const isSorting = (value: unknown): boolean => {
  const sorting = value as Partial<BrainSorting> | null
  return Array.isArray(sorting?.topics) && !!sorting.filed && typeof sorting.filed === 'object'
}

type BrainState = {
  edits: BrainEdits
  sorting: BrainSorting | null
  /** Files read so far while topics are being made. */
  progress: { done: number; total: number } | null
  setSorting: (sorting: BrainSorting) => void
  setProgress: (progress: BrainState['progress']) => void
  addFolder: (name: string, parentId: string | null) => string
  renameFolder: (id: string, name: string) => void
  /** Files of a removed folder go to its parent, else to the unsorted ones; nothing is deleted. */
  removeFolder: (id: string) => void
  restoreEdits: (edits: BrainEdits) => void
  placeAsset: (assetId: string, folderId: string) => void
}

/** The user's own changes to the Brain folders, kept across restarts. */
export const useBrainStore = create<BrainState>((set, get) => {
  const change = (patch: Partial<BrainEdits>): void => {
    const edits = { ...get().edits, ...patch }
    writePersistedJsonSoon(KEY, edits)
    set({ edits })
  }
  return {
    edits: readPersistedJson<BrainEdits>(KEY, NO_BRAIN_EDITS, isEdits),
    sorting: readPersistedJson<BrainSorting | null>(SORTING_KEY, null, isSorting),
    progress: null,
    setSorting: (sorting) => {
      writePersistedJsonSoon(SORTING_KEY, sorting)
      set({ sorting })
    },
    setProgress: (progress) => set({ progress }),
    addFolder: (name, parentId) => {
      const id = `my:${newBoardId()}`
      change({ custom: [...get().edits.custom, { id, name, parentId }] })
      return id
    },
    renameFolder: (id, name) => {
      const { custom, names } = get().edits
      change(
        custom.some((folder) => folder.id === id)
          ? { custom: custom.map((folder) => (folder.id === id ? { ...folder, name } : folder)) }
          : { names: { ...names, [id]: name } }
      )
    },
    removeFolder: (id) => {
      const { custom, removed, placed } = get().edits
      const gone = new Set([id, ...custom.filter((f) => f.parentId === id).map((f) => f.id)])
      const parentId = custom.find((folder) => folder.id === id)?.parentId
      change({
        custom: custom.filter((folder) => !gone.has(folder.id)),
        removed: id.startsWith('my:') ? removed : [...removed, id],
        placed: Object.fromEntries(
          Object.entries(placed).flatMap(([asset, folder]) =>
            !gone.has(folder) ? [[asset, folder]] : parentId ? [[asset, parentId]] : []
          )
        )
      })
    },
    restoreEdits: (edits) => change(edits),
    placeAsset: (assetId, folderId) =>
      change({ placed: { ...get().edits.placed, [assetId]: folderId } })
  }
})
