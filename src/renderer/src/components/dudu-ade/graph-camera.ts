import type { Dot } from './graph-dots'

/** The camera that shows every dot above the covered strip. */
export function wholeView(
  dots: readonly Dot[],
  size: { w: number; h: number },
  covered: number
): { x: number; y: number; scale: number } {
  if (dots.length === 0) {
    return { x: 0, y: 0, scale: 1 }
  }
  const xs = dots.map((dot) => dot.x).sort((a, b) => a - b)
  const ys = dots.map((dot) => dot.y).sort((a, b) => a - b)
  // A stray dot far out must not shrink everything else.
  const cut = Math.floor(dots.length * 0.01)
  const [x0, x1] = [xs[cut], xs.at(-1 - cut)!]
  const [y0, y1] = [ys[cut], ys.at(-1 - cut)!]
  const fit = Math.min(1.4, size.w / (x1 - x0 + 160), (size.h - covered) / (y1 - y0 + 160))
  const scale = Math.max(0.03, fit)
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 + covered / 2 / scale, scale }
}
