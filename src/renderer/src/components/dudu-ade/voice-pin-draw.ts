export type SeaWindow = { key: string; name: string; state: 'ask' | 'work' | 'rest' }
/** `foot`: where the pin meets the water now. */
type Pin = { window: SeaWindow; x: number; foot: number; depth: number; on: boolean }

/** The label floats this far above the water. */
export const STEM = 44
const DOT = { ask: '#ffc677', work: '#5fd3a0', rest: '#8f97a8' }
const FONT = '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", sans-serif'

/** The pins in the water, and the light that runs from the voice to the chosen ones. */
export function drawStems(
  ctx: CanvasRenderingContext2D,
  pins: readonly Pin[],
  from: { x: number; y: number; time: number }
): void {
  for (const { x, foot, depth, on } of pins) {
    if (on) {
      const bend = { x: (from.x + x) / 2, y: Math.min(from.y, foot) - 70 }
      ctx.globalAlpha = 0.9
      ctx.strokeStyle = '#a9c4ff'
      ctx.lineWidth = 1.8
      ctx.beginPath()
      ctx.moveTo(from.x, from.y)
      ctx.quadraticCurveTo(bend.x, bend.y, x, foot)
      ctx.stroke()
      ctx.fillStyle = '#ffffff'
      for (let bead = 0; bead < 4; bead += 1) {
        const t = (from.time * 0.8 + bead / 4) % 1
        const u = 1 - t
        ctx.beginPath()
        ctx.arc(
          u * u * from.x + 2 * u * t * bend.x + t * t * x,
          u * u * from.y + 2 * u * t * bend.y + t * t * foot,
          2.8,
          0,
          7
        )
        ctx.fill()
      }
    }
    ctx.globalAlpha = on ? 1 : 0.75
    ctx.strokeStyle = on ? '#dfe8ff' : '#6f92f5'
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.moveTo(x, foot - STEM + 14)
    ctx.lineTo(x, foot)
    ctx.stroke()
    ctx.beginPath()
    ctx.ellipse(x, foot, 5 + depth * 9, 2 + depth * 3.4, 0, 0, 7)
    ctx.stroke()
  }
}

/** One window's name above its pin; returns how wide it is. */
export function drawLabel(ctx: CanvasRenderingContext2D, { window, x, foot, on }: Pin): number {
  const y = foot - STEM
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.font = `600 13px ${FONT}`
  const name = window.name.length > 11 ? `${window.name.slice(0, 10)}...` : window.name
  const width = ctx.measureText(name).width + 36
  ctx.fillStyle = on ? '#f3f6ff' : 'rgba(12,14,22,.94)'
  ctx.strokeStyle = on ? '#fff' : window.state === 'ask' ? DOT.ask : 'rgba(160,185,255,.28)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.roundRect(x - width / 2, y - 16, width, 32, 16)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = on && window.state === 'rest' ? '#3c69ee' : DOT[window.state]
  ctx.beginPath()
  ctx.arc(x - width / 2 + 14, y, 4, 0, 7)
  ctx.fill()
  ctx.fillStyle = on ? '#0a0a0a' : '#f3f6ff'
  ctx.fillText(name, x - width / 2 + 24, y + 0.5)
  return width
}
