import { createContext, useContext } from 'react'
import type { BoardTerminal } from './board-terminal-listing'
import type { BoardTerminalMeta } from './use-board-terminals'

/** The board's live windows and their status, for cards that show them (decisions, outside tools). */
export type BoardLive = { terminals: BoardTerminal[]; meta: Map<string, BoardTerminalMeta> }

export const BoardLiveContext = createContext<BoardLive>({ terminals: [], meta: new Map() })

export const useBoardLive = (): BoardLive => useContext(BoardLiveContext)
