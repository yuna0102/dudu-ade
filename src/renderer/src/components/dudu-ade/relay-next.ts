import { toast } from 'sonner'
import { newBoardId } from './board-layout-state'
import type { BoardTerminal } from './board-terminal-listing'
import { nextFile, parseNext, runningNodes } from './relay'
import { handOut } from './relay-actions'
import { relayNow, setRelay } from './relay-store'

let reading = false

/** Reads next.json once; new asks run, wait for the user, or end the run. A later goal goes on after done. */
export async function readNext(
  terminals: readonly BoardTerminal[],
  pendingReviews = 0
): Promise<void> {
  if (reading) {
    return
  }
  reading = true
  try {
    await readNextOnce(terminals, pendingReviews)
  } finally {
    reading = false
  }
}

async function readNextOnce(
  terminals: readonly BoardTerminal[],
  pendingReviews: number
): Promise<void> {
  const relay = relayNow()
  if (!relay || runningNodes(relay).length > 0 || relay.proposal) {
    return
  }
  const read = await window.api.shell
    .duduAdeReadCodeFile?.(`${relay.worktreePath}/${nextFile(relay)}`)
    .catch(() => null)
  if (read?.status !== 'ok' || read.mtime <= relay.planMtime) {
    return
  }
  const workers = relay.nodes.filter((n) => !n.conductor).map((n) => n.id)
  const next = parseNext(read.content, workers)
  setRelay(() => ({ planMtime: read.mtime }))
  if (!next) {
    toast('헤드가 쓴 next.json 을 읽지 못했습니다. 형식이나 노드 id 를 확인해 주세요')
  } else if ('done' in next) {
    setRelay(() => ({ done: next.done }))
  } else if (
    relay.confirmEach ||
    next.some((ask) => ask.pause) ||
    // More work while the inbox is full of reviews only piles up; the user decides when to go on.
    (!!relay.reviewLimit && pendingReviews >= relay.reviewLimit)
  ) {
    setRelay((r) => ({
      proposal: next.map((ask) => ({ ...ask, id: newBoardId() })),
      nodes: r.nodes.map((n) =>
        next.some((a) => a.node === n.id) ? { ...n, state: 'waiting' as const } : n
      )
    }))
  } else {
    await handOut(next, terminals)
  }
}
