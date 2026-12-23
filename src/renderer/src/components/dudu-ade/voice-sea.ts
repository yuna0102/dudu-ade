import { readVoice } from '../dictation/voice-spectrum'
import { canvasLoop } from './canvas-loop'
import { drawCrown } from './voice-crown'
import { STEM, drawLabel, drawStems, type SeaWindow } from './voice-pin-draw'
import { movePin, pinSpots, type PinSpot } from './voice-pins'
import { COLS, ROWS, createWater } from './voice-water'
import { createVoiceWords } from './voice-words'

export type SeaMode = 'idle' | 'hear' | 'think' | 'say'
export type { SeaWindow }
type Buoy = {
  window: SeaWindow
  spot: PinSpot
  /** Where the pin meets the water, how near it is, and the dot of the sea under it. */
  x: number
  y: number
  depth: number
  cell: number
  width: number
}
/** Controls at the bottom cover this much of the sea. */
const COVERED = 235

export type Sea = {
  update: (view: {
    mode: SeaMode
    level: number
    windows: readonly SeaWindow[]
    lit: readonly string[]
    /** Being said now; empty lets the letters fall back into the water. */
    words: string
  }) => void
  /** One drop in the water: a word heard or spoken. */
  drop: (strength: number) => void
  stop: () => void
}

const MIDDLE = { col: (COLS - 1) / 2, row: 17 }
const SHORE = 0.43
const SHADES = Array.from({ length: 12 }, (_, n) => `hsl(${224 - n} ${88 + n}% ${46 + n * 4.4}%)`)

/** A sea of dots that carries the voice: every sound is a push in the water and travels outward. Drawing only. */
export function createSea(canvas: HTMLCanvasElement, onPick: (key: string | 'sea') => void): Sea {
  const { height, speed, push, flow } = createWater()
  let mode: SeaMode = 'idle'
  let metered = 0
  let [level, sharp] = [0, 0]
  let windows: readonly SeaWindow[] = []
  let lit = new Set<string>()
  let size = { w: 0, h: 0 }
  let buoys: Buoy[] = []
  let pointer: { col: number; row: number } | null = null
  const crown = new Float32Array(48)
  const words = createVoiceWords()

  const depthOf = (row: number): number => (row / (ROWS - 1)) ** 1.75
  const across = (col: number, depth: number): number =>
    size.w / 2 + (col - MIDDLE.col) * (size.w / COLS) * (0.62 + depth * 2.1)
  const down = (depth: number): number => size.h * (SHORE + 0.015 + depth * (1.02 - SHORE))

  const shoreAt = (): number => size.h * SHORE + 26
  const waterEnd = (): number => Math.max(shoreAt() + 90, size.h - COVERED)
  const depthAt = (y: number): number => (y / size.h - SHORE - 0.015) / (1.02 - SHORE)
  const settle = (window: SeaWindow, spot: PinSpot): Buoy => {
    const [x, y] = [spot.x * size.w, shoreAt() + spot.y * (waterEnd() - shoreAt())]
    const depth = depthAt(y)
    const row = Math.min(ROWS - 2, Math.round(depth ** (1 / 1.75) * (ROWS - 1)))
    const col = MIDDLE.col + (x - size.w / 2) / ((size.w / COLS) * (0.62 + depth * 2.1))
    const cell = row * COLS + Math.max(1, Math.min(COLS - 2, Math.round(col)))
    return { window, spot, x, y, depth, cell, width: 0 }
  }
  const place = (): void => {
    const before = new Map(buoys.map(({ window, spot }) => [window.key, spot]))
    const spots = pinSpots(windows, before)
    // Far ones first, so a nearer label lies over a farther one.
    buoys = windows
      .map((window) => settle(window, spots.get(window.key)!))
      .toSorted((a, b) => a.y - b.y)
  }

  /** The water under a pin now; pin and label ride on it. */
  const waterOf = (buoy: Buoy): number =>
    buoy.y - Math.max(-14, Math.min(20, height[buoy.cell] * (5 + buoy.depth * 14)))

  const loop = canvasLoop(
    canvas,
    (ctx, now) => {
      const time = now / 1000
      const voice = mode === 'hear' ? readVoice() : null
      const loud = voice ? Math.max(voice.low, voice.mid * 0.9, metered * 0.7) : metered
      const wanted = mode === 'hear' ? loud : mode === 'say' ? 0.28 : mode === 'think' ? 0.2 : 0.04
      level += (wanted - level) * (wanted > level ? 0.45 : 0.09)
      sharp += ((voice?.high ?? 0) - sharp) * 0.35

      if (mode === 'hear') {
        // Low sounds heave the middle, clearer ones start smaller rings on both sides.
        push(MIDDLE.col, MIDDLE.row, Math.sin(time * 13) * loud * 0.62, 2.6)
        const side = 9 + 5 * Math.sin(time * 0.9)
        const clear = (voice?.mid ?? loud * 0.5) * 0.34 * Math.sin(time * 19)
        push(MIDDLE.col - side, MIDDLE.row + 4, clear, 1.4)
        push(MIDDLE.col + side, MIDDLE.row + 4, clear, 1.4)
      } else if (mode === 'think') {
        for (const turn of [0, Math.PI]) {
          push(
            MIDDLE.col + Math.cos(time * 2.6 + turn) * 13,
            MIDDLE.row + Math.sin(time * 2.6 + turn) * 7,
            0.14,
            1.6
          )
        }
      }
      if (pointer) {
        push(pointer.col, pointer.row, 0.035, 1.5)
      }
      flow()
      flow()

      const { w, h } = size
      const shore = h * SHORE
      const dawn = ctx.createRadialGradient(w / 2, shore, 0, w / 2, shore, w * (0.34 + level * 0.2))
      dawn.addColorStop(0, `rgba(58,104,245,${0.3 + level * 0.45})`)
      dawn.addColorStop(0.45, `rgba(36,72,200,${0.1 + level * 0.12})`)
      dawn.addColorStop(1, 'rgba(20,40,120,0)')
      ctx.fillStyle = dawn
      ctx.fillRect(0, 0, w, h)

      ctx.globalCompositeOperation = 'lighter'
      drawCrown(ctx, crown, { voice, mode, level, time, w, shore, rise: Math.min(120, h * 0.15) })

      const swell = mode === 'idle' ? 0.55 : 0.3
      for (let r = 0; r < ROWS; r += 1) {
        const depth = depthOf(r)
        const base = down(depth)
        const lift = 5 + depth * 30
        const dot = 1.2 + depth * 2.8
        for (let c = 0; c < COLS; c += 1) {
          const x = across(c, depth)
          if (x < -8 || x > w + 8) {
            continue
          }
          const calm = (Math.sin(c * 0.21 + time * 0.8) + Math.sin(r * 0.38 - time * 1.1)) * 0.22
          const wave = Math.max(-2.2, Math.min(2.6, height[r * COLS + c] * 1.5)) + calm * swell
          const bright = Math.max(0, Math.min(1, 0.4 + wave * 0.4 + depth * 0.14))
          const spark = sharp > 0.05 && (c * 7 + r * 13 + Math.floor(time * 14)) % 29 === 0
          ctx.globalAlpha = Math.min(1, 0.32 + bright * 0.8 + (spark ? sharp : 0))
          ctx.fillStyle = spark ? '#ffffff' : SHADES[Math.round(bright * 11)]
          const side = dot * (0.75 + bright * 0.75)
          ctx.fillRect(x - side / 2, base - wave * lift - side / 2, side, side)
        }
      }

      const pins = buoys.map((buoy) => ({
        ...buoy,
        foot: waterOf(buoy),
        on: lit.has(buoy.window.key)
      }))
      drawStems(ctx, pins, { x: w / 2, y: down(depthOf(MIDDLE.row)), time })

      const written = words.draw(ctx, time, level)
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
      buoys.forEach((buoy, index) => {
        buoy.width = drawLabel(ctx, pins[index])
      })
      return (
        written ||
        mode !== 'idle' ||
        lit.size > 0 ||
        pointer !== null ||
        speed.some((v) => v > 0.02)
      )
    },
    (w, h) => {
      size = { w, h }
      place()
      words.resize(w, h, h * SHORE)
    },
    33
  )

  const at = (event: MouseEvent): { x: number; y: number } => {
    const box = canvas.getBoundingClientRect()
    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }
  const buoyAt = ({ x, y }: { x: number; y: number }): Buoy | undefined =>
    buoys.findLast(
      (buoy) =>
        Math.abs(x - buoy.x) < Math.max(18, buoy.width / 2) &&
        y > buoy.y - STEM - 26 &&
        y < buoy.y + 10
    )
  /** The dot of the sea under a place on screen; null in the sky. */
  const cellAt = ({ x, y }: { x: number; y: number }): { col: number; row: number } | null => {
    const depth = depthAt(y)
    if (depth <= 0) {
      return null
    }
    const row = depth ** (1 / 1.75) * (ROWS - 1)
    const col = MIDDLE.col + (x - size.w / 2) / ((size.w / COLS) * (0.62 + depth * 2.1))
    return { col, row }
  }
  let held: { key: string; x: number; y: number; moved: boolean } | null = null
  canvas.onpointerdown = (event) => {
    const point = at(event)
    const buoy = event.button === 0 ? buoyAt(point) : undefined
    held = buoy ? { key: buoy.window.key, ...point, moved: false } : null
    if (held) {
      canvas.setPointerCapture(event.pointerId)
    }
  }
  /** Pulls the held pin along and plants it where it is let go. */
  const drag = (point: { x: number; y: number }): void => {
    const index = buoys.findIndex((buoy) => buoy.window.key === held?.key)
    if (!held || index === -1) {
      return
    }
    held.moved ||= Math.hypot(point.x - held.x, point.y - held.y) > 5
    if (held.moved) {
      const { window } = buoys[index]
      const foot = point.y + STEM
      const y = (foot - shoreAt()) / (waterEnd() - shoreAt())
      buoys[index] = settle(window, movePin(window.name, { x: point.x / size.w, y }))
      canvas.style.cursor = 'grabbing'
      loop.kick()
    }
  }
  canvas.onpointercancel = () => {
    held = null
  }
  canvas.onclick = (event) => {
    const point = at(event)
    const buoy = buoyAt(point)
    if (held?.moved) {
      const planted = buoys.find((entry) => entry.window.key === held?.key)
      held = null
      if (planted) {
        speed[planted.cell] += 6
        place()
        loop.kick()
      }
      return
    }
    held = null
    const cell = cellAt(point)
    if (buoy) {
      onPick(buoy.window.key)
    } else if (cell) {
      push(cell.col, cell.row, 1.6, 2)
      onPick('sea')
    }
  }
  canvas.onpointermove = (event) => {
    const point = at(event)
    if (held) {
      drag(point)
      return
    }
    pointer = cellAt(point)
    canvas.style.cursor = pointer || buoyAt(point) ? 'pointer' : 'default'
    loop.kick()
  }
  canvas.onpointerleave = () => {
    pointer = null
  }
  return {
    update: (view) => {
      if (view.mode === 'hear' && mode !== 'hear') {
        push(MIDDLE.col, MIDDLE.row, 1.4, 3)
      }
      mode = view.mode
      metered = view.level
      lit = new Set(view.lit)
      words.say(view.words)
      if (view.windows !== windows) {
        windows = view.windows
        place()
      }
      loop.kick()
    },
    drop: (strength) => {
      const col = MIDDLE.col + (Math.random() - 0.5) * 26
      push(col, MIDDLE.row + (Math.random() - 0.3) * 10, strength, 1.8)
      loop.kick()
    },
    stop: loop.stop
  }
}
