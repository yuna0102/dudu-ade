import { useEffect, useRef } from 'react'
import type { TerminalTabActivityStatus } from '@/components/tab-bar/terminal-tab-activity-status'
import type { BoardTerminal } from './board-terminal-listing'
import { useDuduAdeStore } from './dudu-ade-store'
import { relayTick, runningSteps } from './relay'
import { markStep, readNext } from './relay-actions'
import type { BoardTerminalMeta } from './use-board-terminals'

const POLL_MS = 3_000

/** Moves the relay along: marks workers done from their window status and picks up the conductor's next.json. */
export function useRelayWatch(
  terminals: BoardTerminal[],
  meta: Map<string, BoardTerminalMeta>
): void {
  const relay = useDuduAdeStore((s) => s.board.relay)
  const live = useRef(terminals)
  live.current = terminals
  // One string of running steps and their statuses, so the effect runs only when one of them changes.
  const watched = (relay?.steps ?? [])
    .map((step, index) => {
      if (step.state !== 'running' && step.state !== 'seen') {
        return ''
      }
      const key = terminals.find((t) => t.tabId === step.tabId)?.key
      return `${index}:${step.state}:${key ? (meta.get(key)?.status ?? '') : ''}`
    })
    .filter(Boolean)
    .join('|')

  useEffect(() => {
    for (const entry of watched ? watched.split('|') : []) {
      const [index, state, status] = entry.split(':')
      const tick = relayTick(
        { state: state as 'running' | 'seen' },
        (status || undefined) as TerminalTabActivityStatus | undefined
      )
      if (tick) {
        markStep(Number(index), tick, live.current)
      }
    }
  }, [watched])

  const polling = !!relay && runningSteps(relay).length === 0 && !relay.proposal && !relay.done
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
