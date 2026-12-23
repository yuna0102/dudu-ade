import type { Dot } from './graph-dots'

export const COLORS = {
  line: '#4a4b52',
  dot: '#b9bac0',
  topic: '#e4e5ea',
  tag: '#6fc3a5',
  text: '#dcdde2',
  accent: '#5b8bff'
}

export type GraphName = {
  dot: Dot
  x: number
  y: number
  alpha: number
  size: number
  bold: boolean
  text: string
}

const FONT = '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", sans-serif'

/** Writes the names, most important first; one that would run into another is left out until there is room. */
export function drawNames(
  ctx: CanvasRenderingContext2D,
  names: readonly GraphName[],
  color: string
): void {
  const taken: { x0: number; x1: number; y0: number; y1: number }[] = []
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  ctx.fillStyle = color
  const first = names.toSorted(
    (a, b) => Number(b.bold) - Number(a.bold) || b.dot.radius - a.dot.radius
  )
  for (const { x, y, alpha, size, bold, text } of first) {
    ctx.font = `${bold ? 600 : 400} ${size}px ${FONT}`
    const half = ctx.measureText(text).width / 2 + 5
    const box = { x0: x - half, x1: x + half, y0: y - 1, y1: y + size + 3 }
    if (taken.some((b) => box.x0 < b.x1 && box.x1 > b.x0 && box.y0 < b.y1 && box.y1 > b.y0)) {
      continue
    }
    taken.push(box)
    ctx.globalAlpha = alpha
    ctx.fillText(text, x, y)
  }
}
