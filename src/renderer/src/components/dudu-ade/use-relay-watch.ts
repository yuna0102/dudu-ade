import { useEffect, useRef } from 'react'
import type { TerminalTabActivityStatus } from '@/components/tab-bar/terminal-tab-activity-status'
import type { BoardTerminal } from './board-terminal-listing'
import { useDuduAdeStore } from './dudu-ade-store'
import { relayTick, runningNodes, validRelay } from './relay'
import { bindPending, markNode, readNext } from './relay-actions'
import type { BoardTerminalMeta } from './use-board-terminals'

const POLL_MS = 3_000

/**
 * Moves the relay along: binds windows opened for nodes once they appear, marks running nodes done from their
 * window status, and picks up the head's next.json whether the user pressed run or talked to the head directly.
 */
export function useRelayWatch(
  terminals: BoardTerminal[],
  meta: Map<string, BoardTerminalMeta>
): void {
  const relay = validRelay(useDuduAdeStore((s) => s.board.relay))
  const live = useRef(terminals)
  live.current = terminals

  const pending = (relay?.nodes ?? []).some((n) => n.pendingTab)
  const tabs = terminals.map((t) => t.tabId).join('|')
  useEffect(() => {
    if (pending) {
      bindPending(live.current)
    }
  }, [pending, tabs])

  // One string of running nodes and their statuses, so the effect runs only when one of them changes.
  const watched = (relay?.nodes ?? [])
    .filter((n) => n.state === 'running' || n.state === 'seen')
    // Skip nodes whose window status is not known yet (no terminal, or meta not loaded after a restart).
    .filter((n) => !!n.cardKey && meta.has(n.cardKey))
    .map((n) => `${n.id}:${n.state}:${meta.get(n.cardKey!)?.status ?? ''}`)
    .join('|')
  useEffect(() => {
    for (const entry of watched ? watched.split('|') : []) {
      const [id, state, status] = entry.split(':')
      const tick = relayTick(
        { state: state as 'running' | 'seen' },
        (status || undefined) as TerminalTabActivityStatus | undefined
      )
      if (tick) {
        markNode(id, tick, live.current)
      }
    }
  }, [watched])

  const polling = !!relay && runningNodes(relay).length === 0 && !relay.proposal
  useEffect(() => {
    if (!polling) {
      return
    }
    const timer = setInterval(() => {
      if (!document.hidden) {
        void readNext(live.current)
      }
    }, POLL_MS)
    return () => clearInterval(timer)
  }, [polling])
}
