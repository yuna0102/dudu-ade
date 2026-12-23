export type GraphForces = { center: number; repel: number; link: number; distance: number }
export type Body = { x: number; y: number; vx: number; vy: number; held: boolean }
/** Indexes of the two ends. */
export type Spring = readonly [number, number]

const DECAY = 0.0228
const FRICTION = 0.6
const REST = 0.001
const REPEL_UNIT = 110
const CENTER_UNIT = 0.11

/** Springs pull linked dots together while every dot pushes the others away, cooling down until it rests. */
export class GraphForce {
  heat = 1
  private readonly pull: { a: number; b: number; strength: number; bias: number }[]

  constructor(
    readonly bodies: readonly Body[],
    springs: readonly Spring[],
    public forces: GraphForces
  ) {
    const degree = Array.from({ length: bodies.length }, () => 0)
    for (const [a, b] of springs) {
      degree[a] += 1
      degree[b] += 1
    }
    // A dot with many links moves less, so a hub holds its place while its files settle around it.
    this.pull = springs.map(([a, b]) => ({
      a,
      b,
      strength: 1 / Math.min(degree[a], degree[b]),
      bias: degree[a] / (degree[a] + degree[b])
    }))
  }

  /** One step; false once everything rests. `keep` holds it warm while a dot is dragged. */
  step(keep = 0): boolean {
    this.heat += (keep - this.heat) * DECAY
    if (this.heat < REST) {
      return false
    }
    const { bodies, heat } = this
    const { center, repel, link, distance } = this.forces
    for (const { a, b, strength, bias } of this.pull) {
      const from = bodies[a]
      const to = bodies[b]
      const dx = to.x + to.vx - from.x - from.vx || 0.01
      const dy = to.y + to.vy - from.y - from.vy || 0.01
      const length = Math.hypot(dx, dy)
      const force = ((length - distance) / length) * heat * strength * link
      to.vx -= dx * force * bias
      to.vy -= dy * force * bias
      from.vx += dx * force * (1 - bias)
      from.vy += dy * force * (1 - bias)
    }
    const push = repel * REPEL_UNIT * heat
    for (let i = 0; i < bodies.length; i += 1) {
      const one = bodies[i]
      for (let j = i + 1; j < bodies.length; j += 1) {
        const other = bodies[j]
        const dx = one.x - other.x || 0.01 * (i - j)
        const dy = one.y - other.y || 0.01
        const force = push / Math.max(900, dx * dx + dy * dy)
        one.vx += dx * force
        one.vy += dy * force
        other.vx -= dx * force
        other.vy -= dy * force
      }
    }
    for (const body of bodies) {
      body.vx -= body.x * center * CENTER_UNIT * heat
      body.vy -= body.y * center * CENTER_UNIT * heat
      if (body.held) {
        body.vx = 0
        body.vy = 0
      } else {
        body.vx *= FRICTION
        body.vy *= FRICTION
        body.x += body.vx
        body.y += body.vy
      }
    }
    return true
  }
}
