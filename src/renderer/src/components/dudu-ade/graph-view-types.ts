import type { GraphData } from './brain-graph'
import type { GraphForces } from './graph-force'

export type GraphLook = { fade: number; node: number; line: number }
export type GraphOptions = GraphLook & GraphForces
export type GraphView = {
  setData: (data: GraphData) => void
  setOptions: (options: GraphOptions) => void
  /** Keeps these bright and the rest dim; null lifts it. */
  light: (ids: readonly string[] | null) => void
  /** The dot whose note is open. */
  mark: (id: string | null) => void
  fit: () => void
  zoom: (factor: number) => void
  stop: () => void
}
