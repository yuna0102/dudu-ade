import { useCallback, useEffect, useState } from 'react'
import { listLocalBoardTerminals, type BoardTerminal } from './board-terminal-listing'

const BOARD_REFRESH_MS = 5_000

/** Polls the local runtime while the board is open; structural changes only (output streams through each card). */
export function useBoardTerminals(): {
  terminals: BoardTerminal[]
  loaded: boolean
  refresh: () => void
} {
  const [terminals, setTerminals] = useState<BoardTerminal[]>([])
  const [loaded, setLoaded] = useState(false)
  const refresh = useCallback(() => {
    void listLocalBoardTerminals()
      .then((next) => {
        setTerminals((current) => (sameTerminals(current, next) ? current : next))
      })
      .catch(() => undefined)
      .finally(() => setLoaded(true))
  }, [])
  useEffect(() => {
    refresh()
    const interval = setInterval(refresh, BOARD_REFRESH_MS)
    return () => clearInterval(interval)
  }, [refresh])
  return { terminals, loaded, refresh }
}

function sameTerminals(a: BoardTerminal[], b: BoardTerminal[]): boolean {
  return (
    a.length === b.length &&
    a.every((terminal, index) => {
      const other = b[index]
      return (
        terminal.key === other.key &&
        terminal.ptyId === other.ptyId &&
        terminal.title === other.title &&
        terminal.connected === other.connected
      )
    })
  )
}
