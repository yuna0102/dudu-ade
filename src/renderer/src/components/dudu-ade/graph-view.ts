import type { GraphNode } from './brain-graph'
import { canvasLoop } from './canvas-loop'
import { placeDots, type Dot } from './graph-dots'
import { GraphForce } from './graph-force'
import { wholeView } from './graph-camera'
import type { GraphOptions, GraphView } from './graph-view-types'
import { COLORS, drawNames, type GraphName } from './graph-names'

export type { GraphOptions, GraphView } from './graph-view-types'

const DIM = 0.13
/** Topics keep their names when zoomed out; a sky of nameless dots helps nobody. */
const TOPIC_NAMES = 3.2
const START_STEPS = 90

/** The graph as Obsidian draws it: dots sized by their links, names that appear up close, neighbours lit on hover. */
export function createGraphView(
  canvas: HTMLCanvasElement,
  options: GraphOptions,
  onOpen: (node: GraphNode) => void,
  /** Height at the bottom that something else covers. */
  covered = 0
): GraphView {
  let dots: Dot[] = []
  let byId = new Map<string, Dot>()
  let lines: [Dot, Dot][] = []
  let force = new GraphForce([], [], options)
  let look: GraphOptions = options
  let size = { w: 0, h: 0 }
  const camera = { x: 0, y: 0, scale: 0.3 }
  let goal: typeof camera | null = null
  // Until the user moves it, the view keeps the whole graph in sight.
  let following = true
  let hover: Dot | null = null
  let lit: Set<string> | null = null
  let marked: string | null = null
  let focus = 0
  let shownFocus: ReadonlySet<string> | null = null
  let press: { dot: Dot | null; x: number; y: number; moved: boolean } | null = null

  const whole = (): typeof camera => wholeView(dots, size, covered)
  const toScreen = (dot: Dot): [number, number] => [
    size.w / 2 + (dot.x - camera.x) * camera.scale,
    size.h / 2 + (dot.y - camera.y) * camera.scale
  ]
  const radiusOf = (dot: Dot): number => dot.radius * look.node * Math.sqrt(camera.scale)

  const loop = canvasLoop(
    canvas,
    (ctx, _now, elapsed) => {
      const moving = force.step(press?.dot && press.moved ? 0.3 : 0)
      const wanted = following ? whole() : goal
      let gliding = false
      if (wanted) {
        const ease = 1 - 0.002 ** (elapsed / 700)
        gliding = Math.abs(wanted.scale / camera.scale - 1) > 0.004
        camera.x += (wanted.x - camera.x) * ease
        camera.y += (wanted.y - camera.y) * ease
        camera.scale *= (wanted.scale / camera.scale) ** ease
        if (!gliding && !following) {
          goal = null
        }
      }
      const strong = hover ? new Set([hover.node.id, ...hover.near]) : lit
      if (strong) {
        shownFocus = strong
      }
      const aim = strong ? 1 : 0
      focus += (aim - focus) * Math.min(1, elapsed / 90)
      if (Math.abs(aim - focus) < 0.01) {
        focus = aim
        shownFocus = strong
      }
      const alphaOf = (dot: Dot): number =>
        !shownFocus || shownFocus.has(dot.node.id) ? 1 : 1 - (1 - DIM) * focus

      const inView = ([x, y]: [number, number], room: number): boolean =>
        x > -room && x < size.w + room && y > -room && y < size.h + room
      const strokes = (pick: (a: Dot, b: Dot) => boolean, color: string, alpha: number): void => {
        ctx.globalAlpha = alpha
        ctx.strokeStyle = color
        ctx.beginPath()
        for (const [a, b] of lines) {
          if (pick(a, b)) {
            const [ax, ay] = toScreen(a)
            const [bx, by] = toScreen(b)
            if (Math.max(ax, bx) > 0 && Math.min(ax, bx) < size.w) {
              ctx.moveTo(ax, ay)
              ctx.lineTo(bx, by)
            }
          }
        }
        ctx.stroke()
      }
      ctx.lineWidth = look.line * Math.max(0.6, Math.min(1.4, Math.sqrt(camera.scale) * 1.6))
      const from = hover
      const tied = (a: Dot, b: Dot): boolean =>
        from ? a === from || b === from : !!lit?.has(a.node.id) && lit.has(b.node.id)
      strokes((a, b) => !tied(a, b), COLORS.line, 0.75 * (1 - 0.8 * focus))
      if (focus > 0) {
        strokes(tied, COLORS.accent, 0.35 + 0.6 * focus)
      }

      const groups = new Map<string, Dot[]>()
      for (const dot of dots) {
        if (!inView(toScreen(dot), 40)) {
          continue
        }
        const color =
          dot === hover || dot.node.id === marked
            ? COLORS.accent
            : (dot.node.color ?? COLORS[dot.node.kind === 'file' ? 'dot' : dot.node.kind])
        const key = `${color}|${alphaOf(dot).toFixed(2)}`
        const list = groups.get(key)
        if (list) {
          list.push(dot)
        } else {
          groups.set(key, [dot])
        }
      }
      for (const [key, list] of groups) {
        const [color, alpha] = key.split('|')
        ctx.globalAlpha = Number(alpha)
        ctx.fillStyle = color
        ctx.beginPath()
        for (const dot of list) {
          const [x, y] = toScreen(dot)
          const radius = Math.max(1.3, radiusOf(dot))
          ctx.moveTo(x + radius, y)
          ctx.arc(x, y, radius, 0, 7)
        }
        ctx.fill()
      }

      const closeness = Math.log2(camera.scale) + 1.2 + look.fade
      const names: GraphName[] = []
      for (const dot of dots) {
        const { name, kind } = dot.node
        const at = toScreen(dot)
        const base =
          closeness +
          (kind === 'topic' ? TOPIC_NAMES : 0) +
          (shownFocus?.has(dot.node.id) ? 1.5 * focus : 0)
        const alpha = dot === hover ? 1 : Math.max(0, Math.min(1, base)) * alphaOf(dot)
        if (alpha < 0.04 || !inView(at, 80)) {
          continue
        }
        names.push({
          dot,
          x: at[0],
          y: at[1] + radiusOf(dot) + 4,
          alpha,
          size:
            Math.max(10.5, Math.min(16, 12 * Math.sqrt(camera.scale) + 3)) +
            (kind === 'topic' || dot === hover ? 1.5 : 0),
          bold: kind === 'topic' || dot === hover,
          text: name.length > 28 && dot !== hover ? `${name.slice(0, 27)}…` : name
        })
      }
      drawNames(ctx, names, COLORS.text)
      return moving || gliding || focus !== aim
    },
    (w, h) => {
      size = { w, h }
      if (following) {
        Object.assign(camera, whole())
      }
    },
    60_000
  )

  const pointAt = (event: MouseEvent): [number, number] => {
    const box = canvas.getBoundingClientRect()
    return [event.clientX - box.left, event.clientY - box.top]
  }
  const dotAt = (event: MouseEvent): Dot | null => {
    const [px, py] = pointAt(event)
    let best: Dot | null = null
    let nearest = Infinity
    for (const dot of dots) {
      const [x, y] = toScreen(dot)
      const distance = Math.hypot(x - px, y - py) - radiusOf(dot)
      if (distance < Math.min(7, nearest)) {
        nearest = distance
        best = dot
      }
    }
    return best
  }
  const zoomAt = (factor: number, [px, py]: [number, number]): void => {
    following = false
    goal = null
    const scale = Math.min(6, Math.max(0.03, camera.scale * factor))
    // The place under the pointer stays under it.
    const shift = 1 / camera.scale - 1 / scale
    camera.x += (px - size.w / 2) * shift
    camera.y += (py - size.h / 2) * shift
    camera.scale = scale
    loop.kick()
  }
  canvas.onpointerdown = (event) => {
    if (event.button === 0) {
      press = { dot: dotAt(event), x: event.clientX, y: event.clientY, moved: false }
      canvas.setPointerCapture(event.pointerId)
    }
  }
  canvas.onpointermove = (event) => {
    if (!press) {
      const next = dotAt(event)
      if (next !== hover) {
        hover = next
        canvas.style.cursor = next ? 'pointer' : 'grab'
        loop.kick()
      }
      return
    }
    const dx = event.clientX - press.x
    const dy = event.clientY - press.y
    press.moved ||= Math.hypot(dx, dy) > 4
    if (!press.moved) {
      return
    }
    following = false
    goal = null
    if (press.dot) {
      const [x, y] = pointAt(event)
      press.dot.held = true
      press.dot.x = camera.x + (x - size.w / 2) / camera.scale
      press.dot.y = camera.y + (y - size.h / 2) / camera.scale
      force.heat = Math.max(force.heat, 0.25)
    } else {
      camera.x -= dx / camera.scale
      camera.y -= dy / camera.scale
      Object.assign(press, { x: event.clientX, y: event.clientY })
    }
    loop.kick()
  }
  const release = (open: boolean): void => {
    const held = press
    press = null
    if (held?.dot) {
      held.dot.held = false
      if (open && !held.moved) {
        onOpen(held.dot.node)
      }
    }
  }
  canvas.onpointerup = () => release(true)
  canvas.onpointercancel = () => release(false)
  canvas.onpointerleave = () => {
    hover = null
    loop.kick()
  }
  const onWheel = (event: WheelEvent): void => {
    event.preventDefault()
    zoomAt(Math.exp(-event.deltaY * (event.ctrlKey ? 0.012 : 0.0028)), pointAt(event))
  }
  canvas.addEventListener('wheel', onWheel, { passive: false })

  return {
    setData: ({ nodes, links }) => {
      const before = byId
      const fresh = before.size === 0
      ;({ dots, byId, lines } = placeDots(nodes, links, before))
      const order = new Map(dots.map((dot, index) => [dot, index]))
      force = new GraphForce(
        dots,
        lines.map(([a, b]) => [order.get(a)!, order.get(b)!] as const),
        look
      )
      hover = hover && (byId.get(hover.node.id) ?? null)
      if (fresh) {
        // Opens half settled instead of as an explosion.
        for (let step = 0; step < START_STEPS; step += 1) {
          force.step()
        }
        Object.assign(camera, whole())
      } else {
        force.heat = 0.35
      }
      loop.kick()
    },
    setOptions: (next) => {
      const pushed = (['center', 'repel', 'link', 'distance'] as const).some(
        (key) => next[key] !== look[key]
      )
      look = next
      force.forces = next
      if (pushed) {
        force.heat = Math.max(force.heat, 0.5)
      }
      loop.kick()
    },
    light: (ids) => {
      lit = ids ? new Set(ids) : null
      loop.kick()
    },
    mark: (id) => {
      marked = id
      loop.kick()
    },
    fit: () => {
      following = true
      loop.kick()
    },
    zoom: (factor) => zoomAt(factor, [size.w / 2, size.h / 2]),
    stop: () => {
      loop.stop()
      canvas.removeEventListener('wheel', onWheel)
    }
  }
}
