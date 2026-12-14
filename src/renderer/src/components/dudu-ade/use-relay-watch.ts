import { useEffect, useRef } from 'react'
import type { TerminalTabActivityStatus } from '@/components/tab-bar/terminal-tab-activity-status'
import type { BoardTerminal } from './board-terminal-listing'
import { useDuduAdeStore } from './dudu-ade-store'
import { headOf, runningNodes, validRelay } from './relay'
import { useAppStore } from '@/store'
import { paneKeyOf } from './board-agent-labels'
import { bindPending, checkResults, markNode, setLimited } from './relay-actions'
import { readNext } from './relay-next'
import { useInboxItems } from './use-inbox-items'
import { isLimited, nodeAgent, usageFor } from './relay-usage'
import { setupFromHead } from './relay-head'
import { relayTick } from './relay-process'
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

  const opening = (relay?.nodes ?? []).some((n) => n.pendingTab)
  const tabs = terminals.map((t) => t.tabId).join('|')
  useEffect(() => {
    if (opening) {
      bindPending(live.current)
    }
  }, [opening, tabs])

  const headKey = relay ? headOf(relay)?.cardKey : undefined
  const headLive = !!headKey && terminals.some((t) => t.key === headKey)
  const needsSetup = !!relay && headLive && (!relay.worktreePath || relay.told === undefined)
  useEffect(() => {
    if (needsSetup) {
      void setupFromHead(live.current)
    }
  }, [needsSetup])

  // One string of running nodes and their statuses, so the effect runs only when one of them changes.
  const watched = (relay?.nodes ?? [])
    .filter((n) => (n.state === 'running' || n.state === 'seen') && !n.awaitingFile)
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
        void markNode(id, tick, live.current)
      }
    }
  }, [watched])

  // Working nodes whose AI hit its usage limit wait; when the limit lifts they are told to go on.
  const limits = useAppStore((s) => s.rateLimits)
  const models = useDuduAdeStore((s) => s.terminalModels)
  const limitKey = (relay?.nodes ?? [])
    .filter((n) => n.state === 'running' || n.state === 'seen')
    .flatMap((n) => {
      const terminal = terminals.find((t) => t.key === n.cardKey)
      const info = terminal ? models[paneKeyOf(terminal)] : undefined
      const usage = usageFor(nodeAgent(n, info), limits, info?.model)
      // No usage yet (startup, failed fetch) says nothing about the limit; leave the node as it is.
      return usage ? [`${n.id}:${isLimited(usage) ? 1 : 0}`] : []
    })
    .join('|')
  useEffect(() => {
    for (const entry of limitKey ? limitKey.split('|') : []) {
      const [id, limited] = entry.split(':')
      void setLimited(id, limited === '1', live.current)
    }
  }, [limitKey])

  const awaiting = (relay?.nodes ?? []).some((n) => n.awaitingFile)
  useEffect(() => {
    if (!awaiting) {
      return
    }
    const timer = setInterval(() => void checkResults(live.current), POLL_MS)
    return () => clearInterval(timer)
  }, [awaiting])

  // Reviews waiting in the inbox (the same list the user sees) hold back new hand-outs at the review limit.
  const inbox = useInboxItems()
  const pending = useRef(0)
  pending.current = relay?.reviewLimit ? inbox.filter((i) => i.level !== 'low').length : 0

  const polling =
    !!relay && !!relay.worktreePath && runningNodes(relay).length === 0 && !relay.proposal
  useEffect(() => {
    if (!polling) {
      return
    }
    const timer = setInterval(() => {
      if (!document.hidden) {
        void readNext(live.current, pending.current)
      }
    }, POLL_MS)
    return () => clearInterval(timer)
  }, [polling])
}
