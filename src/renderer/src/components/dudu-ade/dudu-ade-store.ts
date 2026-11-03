import { create } from 'zustand'
import type { CollectedAssetKind } from './asset-path-extraction'
import {
  ASSET_CARD_SIZE,
  emptyBoardLayout,
  findFreeSlot,
  isBoardLayout,
  type BoardCardGeometry,
  type BoardLayout,
  type BoardViewport
} from './board-layout-state'
import { readPersistedJson, writePersistedJsonSoon } from './dudu-ade-persistence'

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

const BOARD_STORAGE_KEY = 'dudu-ade:board:v1'
const ASSETS_STORAGE_KEY = 'dudu-ade:assets:v1'
const MAX_ASSETS = 500

type DuduAdeState = {
  panel: DuduAdePanel | null
  board: BoardLayout
  assets: CollectedAsset[]
  openPanel: (panel: DuduAdePanel) => void
  closePanel: () => void
  setViewport: (viewport: BoardViewport) => void
  setTerminalCard: (key: string, geometry: BoardCardGeometry) => void
  setTerminalCards: (cards: Record<string, BoardCardGeometry>) => void
  hideTerminal: (key: string) => void
  showAllTerminals: () => void
  addAssetCard: (assetId: string) => void
  setAssetCard: (assetId: string, geometry: BoardCardGeometry) => void
  removeAssetCard: (assetId: string) => void
  recordAssets: (found: Omit<CollectedAsset, 'firstSeenAt' | 'lastSeenAt'>[], now: number) => void
  forgetAsset: (assetId: string) => void
  clearAssets: () => void
}

function isAssetList(value: unknown): boolean {
  return Array.isArray(value)
}

function persistBoard(board: BoardLayout): BoardLayout {
  writePersistedJsonSoon(BOARD_STORAGE_KEY, board)
  return board
}

function persistAssets(assets: CollectedAsset[]): CollectedAsset[] {
  writePersistedJsonSoon(ASSETS_STORAGE_KEY, assets)
  return assets
}

export const useDuduAdeStore = create<DuduAdeState>()((set) => ({
  panel: null,
  board: readPersistedJson(BOARD_STORAGE_KEY, emptyBoardLayout(), isBoardLayout),
  assets: readPersistedJson<CollectedAsset[]>(ASSETS_STORAGE_KEY, [], isAssetList),
  openPanel: (panel) => set({ panel }),
  closePanel: () => set({ panel: null }),
  setViewport: (viewport) => set((state) => ({ board: persistBoard({ ...state.board, viewport }) })),
  setTerminalCard: (key, geometry) =>
    set((state) => ({
      board: persistBoard({
        ...state.board,
        terminalCards: { ...state.board.terminalCards, [key]: geometry }
      })
    })),
  setTerminalCards: (cards) =>
    set((state) => ({
      board: persistBoard({
        ...state.board,
        terminalCards: { ...state.board.terminalCards, ...cards }
      })
    })),
  hideTerminal: (key) =>
    set((state) => ({
      board: persistBoard({
        ...state.board,
        hiddenTerminalKeys: [...new Set([...state.board.hiddenTerminalKeys, key])]
      })
    })),
  showAllTerminals: () =>
    set((state) => ({ board: persistBoard({ ...state.board, hiddenTerminalKeys: [] }) })),
  addAssetCard: (assetId) =>
    set((state) => {
      if (state.board.assetCards.some((card) => card.assetId === assetId)) {
        return {}
      }
      const occupied = [...Object.values(state.board.terminalCards), ...state.board.assetCards]
      const slot = findFreeSlot(occupied, ASSET_CARD_SIZE, 6)
      return {
        board: persistBoard({
          ...state.board,
          assetCards: [...state.board.assetCards, { ...slot, assetId }]
        })
      }
    }),
  setAssetCard: (assetId, geometry) =>
    set((state) => ({
      board: persistBoard({
        ...state.board,
        assetCards: state.board.assetCards.map((card) =>
          card.assetId === assetId ? { ...geometry, assetId } : card
        )
      })
    })),
  removeAssetCard: (assetId) =>
    set((state) => ({
      board: persistBoard({
        ...state.board,
        assetCards: state.board.assetCards.filter((card) => card.assetId !== assetId)
      })
    })),
  recordAssets: (found, now) =>
    set((state) => {
      if (found.length === 0) {
        return {}
      }
      const byId = new Map(state.assets.map((asset) => [asset.id, asset]))
      for (const asset of found) {
        const existing = byId.get(asset.id)
        // Keep the first terminal that produced it as the source; later mentions only refresh recency.
        byId.set(
          asset.id,
          existing ? { ...existing, lastSeenAt: now } : { ...asset, firstSeenAt: now, lastSeenAt: now }
        )
      }
      const assets = [...byId.values()]
        .sort((a, b) => b.firstSeenAt - a.firstSeenAt)
        .slice(0, MAX_ASSETS)
      return { assets: persistAssets(assets) }
    }),
  forgetAsset: (assetId) =>
    set((state) => ({
      assets: persistAssets(state.assets.filter((asset) => asset.id !== assetId)),
      board: persistBoard({
        ...state.board,
        assetCards: state.board.assetCards.filter((card) => card.assetId !== assetId)
      })
    })),
  clearAssets: () =>
    set((state) => ({
      assets: persistAssets([]),
      board: persistBoard({ ...state.board, assetCards: [] })
    }))
}))

export function collectedAssetId(kind: CollectedAssetKind, location: string): string {
  return `${kind}:${location}`
}
