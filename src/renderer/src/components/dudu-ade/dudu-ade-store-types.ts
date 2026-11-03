import type { TerminalAgentModel } from '../../../../shared/dudu-ade-terminal-models'
import type { CollectedAssetKind } from './asset-path-extraction'
import type {
  BoardCardGeometry,
  BoardCategory,
  BoardLayout,
  BoardNote,
  BoardNoteKind,
  BoardViewport,
  BoardWorkspaces
} from './board-layout-state'

export type DuduAdePanel = 'board' | 'assets'

export type CollectedAssetSource = {
  terminalTitle: string | null
  worktreeId: string
  worktreePath: string
  branch: string
  tabId: string
  leafId: string
}

export type CollectedAsset = {
  id: string
  kind: CollectedAssetKind
  location: string
  firstSeenAt: number
  lastSeenAt: number
  source: CollectedAssetSource
}

export type AssetDockState = {
  open: boolean
  width: number
  pinnedIds: string[]
  /** Assets first seen after this get the "new" badge. */
  seenAt: number
}

export type FocusRequest = { key: string; at: number }

export type DuduAdeState = {
  panel: DuduAdePanel | null
  workspaces: BoardWorkspaces
  board: BoardLayout
  assets: CollectedAsset[]
  dock: AssetDockState
  previewAssetId: string | null
  focusRequest: FocusRequest | null
  terminalModels: Record<string, TerminalAgentModel>
  openPanel: (panel: DuduAdePanel) => void
  closePanel: () => void
  // Boards (workspaces)
  switchBoard: (id: string) => void
  addBoard: (name: string) => void
  renameBoard: (id: string, name: string) => void
  deleteBoard: (id: string) => void
  // Active board
  updateBoard: (update: (board: BoardLayout) => Partial<BoardLayout>) => void
  setViewport: (viewport: BoardViewport) => void
  setCard: (key: string, geometry: BoardCardGeometry) => void
  setCards: (cards: Record<string, BoardCardGeometry>) => void
  removeCard: (key: string) => void
  showTerminal: (key: string, geometry: BoardCardGeometry) => void
  addAssetCard: (assetId: string, at?: { x: number; y: number }) => void
  addNote: (kind: BoardNoteKind, at: { x: number; y: number }, note?: Partial<BoardNote>) => void
  updateNote: (key: string, patch: Partial<BoardNote>) => void
  createCategory: (name: string, anchor: { x: number; y: number }) => string
  updateCategory: (id: string, patch: Partial<BoardCategory>) => void
  /** Moves a category's cards and its frame together. */
  moveCategory: (id: string, keys: readonly string[], dx: number, dy: number) => void
  deleteCategory: (id: string) => void
  assignCategory: (keys: readonly string[], categoryId: string | null) => void
  focusCard: (key: string) => void
  // Assets
  recordAssets: (found: Omit<CollectedAsset, 'firstSeenAt' | 'lastSeenAt'>[], now: number) => void
  forgetAsset: (assetId: string) => void
  clearAssets: () => void
  setDock: (patch: Partial<AssetDockState>) => void
  togglePinAsset: (assetId: string) => void
  setPreviewAsset: (assetId: string | null) => void
  setTerminalModels: (models: Record<string, TerminalAgentModel>) => void
}

