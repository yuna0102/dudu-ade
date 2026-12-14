import type { AgentActivity } from '../../../../shared/dudu-ade-code-board'
import { paneKeyOf } from './board-agent-labels'
import type { BoardTerminal } from './board-terminal-listing'
import type { BoardRelay } from './relay'

export type FileConflict = { a: string; b: string; files: string[] }

/** Code files each node's window (and its sub-agents) edited since its current ask was sent. */
export function nodeFiles(
  relay: Pick<BoardRelay, 'nodes'>,
  terminals: readonly BoardTerminal[],
  activity: readonly AgentActivity[]
): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>()
  for (const node of relay.nodes) {
    const terminal = node.cardKey ? terminals.find((t) => t.key === node.cardKey) : undefined
    // Only nodes working now can clash; one that finished before the other started handed over in order.
    const active = node.state === 'running' || node.state === 'seen'
    if (!terminal || node.conductor || !active || !node.sentAt) {
      continue
    }
    const pane = paneKeyOf(terminal)
    const since = node.sentAt
    const files = activity
      .filter((entry) => entry.paneKey === pane)
      .flatMap((entry) => entry.files)
      .filter((file) => file.at >= since && !file.path.includes('/.dudu-relay/'))
      .map((file) => file.path)
    out.set(node.id, new Set(files))
  }
  return out
}

/** Pairs of nodes that edited the same file: their changes may clash when merged. */
export function fileConflicts(files: ReadonlyMap<string, ReadonlySet<string>>): FileConflict[] {
  const ids = [...files.keys()]
  const out: FileConflict[] = []
  for (const [i, a] of ids.entries()) {
    for (const b of ids.slice(i + 1)) {
      const shared = [...files.get(a)!].filter((path) => files.get(b)!.has(path))
      if (shared.length > 0) {
        out.push({ a, b, files: shared })
      }
    }
  }
  return out
}

const base = (path: string): string => path.split('/').pop() ?? path

/** One inbox item per clashing pair, pointing at the first node's terminal. */
export function conflictItems(
  relay: Pick<BoardRelay, 'nodes'>,
  conflicts: readonly FileConflict[]
): { key: string; cardKey: string; level: 'medium'; reason: string }[] {
  const node = (id: string) => relay.nodes.find((n) => n.id === id)
  return conflicts.flatMap((c) => {
    const a = node(c.a)
    const b = node(c.b)
    return a?.cardKey && b
      ? [
          {
            key: `relay:conflict:${c.a}:${c.b}`,
            cardKey: a.cardKey,
            level: 'medium' as const,
            reason: `${a.role}와 ${b.role}가 같은 파일을 고쳤습니다: ${c.files.map(base).slice(0, 3).join(', ')}`
          }
        ]
      : []
  })
}
