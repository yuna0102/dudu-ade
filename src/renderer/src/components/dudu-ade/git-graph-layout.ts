import type { GitGraphCommit } from '../../../../shared/dudu-ade-code-board'

export type GraphRow = {
  commit: GitGraphCommit
  lane: number
  /** Lines from this row to the next: from lane, to lane. */
  edges: { from: number; to: number }[]
}

/**
 * Lanes for a newest-first history: each lane waits for the commit it points to. A merge opens a lane for its
 * second parent; lanes that point to the same commit join when it is reached.
 */
export function layoutGitGraph(commits: readonly GitGraphCommit[]): {
  rows: GraphRow[]
  lanes: number
} {
  const lanes: (string | null)[] = []
  const rows: GraphRow[] = []
  let widest = 1
  const free = (): number => {
    const index = lanes.indexOf(null)
    if (index !== -1) {
      return index
    }
    lanes.push(null)
    return lanes.length - 1
  }
  const snapshots: { before: (string | null)[]; after: (string | null)[] }[] = []
  for (const commit of commits) {
    const before = [...lanes]
    let lane = lanes.indexOf(commit.hash)
    if (lane < 0) {
      lane = free()
    }
    // Other lanes waiting for this commit end here.
    lanes.forEach((waiting, index) => {
      if (waiting === commit.hash && index !== lane) {
        lanes[index] = null
      }
    })
    const [first, ...rest] = commit.parents
    lanes[lane] = first ?? null
    for (const parent of rest) {
      if (!lanes.includes(parent)) {
        lanes[free()] = parent
      }
    }
    widest = Math.max(widest, lanes.length)
    snapshots.push({ before, after: [...lanes] })
    rows.push({ commit, lane, edges: [] })
  }
  // Every open lane draws a line to the next row: straight down, or into the next commit when it waits for it.
  for (let i = 0; i < rows.length - 1; i += 1) {
    const row = rows[i]
    const next = rows[i + 1]
    const { before, after } = snapshots[i]
    const seen = new Set<string>()
    const add = (from: number, to: number): void => {
      if (!seen.has(`${from}>${to}`)) {
        seen.add(`${from}>${to}`)
        row.edges.push({ from, to })
      }
    }
    after.forEach((waiting, index) => {
      if (!waiting) {
        return
      }
      const to = next.commit.hash === waiting ? next.lane : index
      if (before[index] === waiting) {
        add(index, to)
      }
      if (row.commit.parents.includes(waiting)) {
        add(row.lane, to)
      }
    })
  }
  return { rows, lanes: widest }
}
