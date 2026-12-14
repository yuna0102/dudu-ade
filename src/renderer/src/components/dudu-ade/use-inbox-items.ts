import { useBoardLive } from './board-live'
import { decisionItems, type DecisionItem } from './decision-items'
import { useDuduAdeStore } from './dudu-ade-store'
import { useDismissed } from './inbox-dismissed'
import { validRelay } from './relay'
import { conflictItems, fileConflicts, nodeFiles } from './relay-conflicts'

/** Everything that waits on the user on this board, most urgent first; the inbox and the decisions card share it. */
export function useInboxItems(): DecisionItem[] {
  const { terminals, meta } = useBoardLive()
  const relay = useDuduAdeStore((s) => s.board.relay)
  const names = useDuduAdeStore((s) => s.board.names)
  const links = useDuduAdeStore((s) => s.board.links)
  const activity = useDuduAdeStore((s) => s.agentActivity)
  const boardId = useDuduAdeStore((s) => s.board.id)
  const dismissed = useDismissed((s) => s.keys)
  const valid = validRelay(relay)
  const clashes = valid
    ? conflictItems(valid, fileConflicts(nodeFiles(valid, terminals, activity)))
    : []
  // Dismissed keys are per board, so the same window on two boards is handled on each.
  return decisionItems(terminals, meta, relay, links, names, clashes).filter(
    (item) => !dismissed.includes(`${boardId}:${item.key}`)
  )
}
