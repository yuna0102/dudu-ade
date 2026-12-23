import { readPersistedJson, writePersistedJsonSoon } from './dudu-ade-persistence'

/** A place on the visible water: across 0 to 1, and from the horizon (0) to the near edge (1). */
export type PinSpot = { x: number; y: number }

const KEY = 'dudu-ade:sea-pins:v1'
/** Spread over the whole water; near neighbours in the list are far apart, so a few already look scattered. */
const SPOTS: PinSpot[] = [
  { x: 0.5, y: 0.12 },
  { x: 0.17, y: 0.36 },
  { x: 0.83, y: 0.3 },
  { x: 0.37, y: 0.62 },
  { x: 0.67, y: 0.7 },
  { x: 0.1, y: 0.88 },
  { x: 0.91, y: 0.84 },
  { x: 0.3, y: 0.08 }
]

const isSpots = (raw: unknown): boolean =>
  !!raw &&
  typeof raw === 'object' &&
  Object.values(raw).every(
    (spot) => Number.isFinite((spot as PinSpot)?.x) && Number.isFinite((spot as PinSpot)?.y)
  )

let moved = readPersistedJson<Record<string, PinSpot>>(KEY, {}, isSpots)

const clamp = (value: number, from: number, to: number): number =>
  Math.max(from, Math.min(to, value))

/** Where each window's pin stands: where the user put it, else a free spot it keeps while others come and go. */
export function pinSpots(
  windows: readonly { key: string; name: string }[],
  before: ReadonlyMap<string, PinSpot>,
  chosen: Readonly<Record<string, PinSpot>> = moved
): Map<string, PinSpot> {
  const spots = new Map<string, PinSpot>()
  for (const { key, name } of windows) {
    const spot = chosen[name] ?? before.get(key)
    if (spot) {
      spots.set(key, spot)
    }
  }
  for (const { key } of windows) {
    if (!spots.has(key)) {
      const used = [...spots.values()]
      const room = (spot: PinSpot): number =>
        Math.min(1, ...used.map((other) => Math.hypot(spot.x - other.x, (spot.y - other.y) * 0.6)))
      spots.set(
        key,
        SPOTS.find((spot) => room(spot) > 0.16) ?? SPOTS.toSorted((a, b) => room(b) - room(a))[0]
      )
    }
  }
  return spots
}

/** Remembered by name, so the pin is there again after the window reopened. */
export function movePin(name: string, spot: PinSpot): PinSpot {
  const kept = { x: clamp(spot.x, 0.05, 0.95), y: clamp(spot.y, 0, 1) }
  moved = { ...moved, [name]: kept }
  writePersistedJsonSoon(KEY, moved)
  return kept
}
