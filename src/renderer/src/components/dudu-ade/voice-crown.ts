import type { VoiceBands } from '../dictation/voice-spectrum'

/** The voice itself, as a crown of light along the horizon. */
export function drawCrown(
  ctx: CanvasRenderingContext2D,
  crown: Float32Array,
  now: {
    voice: VoiceBands | null
    mode: string
    level: number
    time: number
    w: number
    shore: number
    rise: number
  }
): void {
  const { voice, mode, level, time, w, shore, rise } = now
  for (let index = 0; index < crown.length; index += 1) {
    const heard = voice
      ? Math.max(0, voice.bins[Math.floor((110 + index * 62) / voice.hertz)] / 255 - 0.2) * 1.2
      : mode === 'say'
        ? level * (0.35 + 0.65 * Math.abs(Math.sin(time * 6 + index * 0.6))) * (1 - index / 48)
        : 0
    crown[index] += (heard - crown[index]) * (heard > crown[index] ? 0.5 : 0.14)
  }
  if (mode !== 'hear' && mode !== 'say') {
    return
  }
  for (const [scale, alpha] of [
    [1, 0.2],
    [0.62, 0.34],
    [0.3, 0.6]
  ]) {
    ctx.beginPath()
    for (let index = -47; index <= 47; index += 1) {
      ctx.lineTo(w / 2 + index * w * 0.0062, shore + 4 - crown[Math.abs(index)] * rise * scale)
    }
    ctx.strokeStyle = `rgba(150,184,255,${alpha})`
    ctx.lineWidth = 1.5
    ctx.stroke()
  }
}
