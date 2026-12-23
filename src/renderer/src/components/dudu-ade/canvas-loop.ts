/** Draws a canvas while it moves, and slowly while it only breathes; nothing runs once it is hidden or closed. */
export function canvasLoop(
  canvas: HTMLCanvasElement,
  /** Returns true while something still moves. */
  draw: (ctx: CanvasRenderingContext2D, now: number, elapsed: number) => boolean,
  onSize: (width: number, height: number) => void,
  idleMs = 50
): { kick: () => void; stop: () => void } {
  const ctx = canvas.getContext('2d')
  let frame = 0
  let rest: ReturnType<typeof setTimeout> | undefined
  let last = 0
  let stopped = false
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const kick = (): void => {
    if (!frame && !stopped) {
      frame = requestAnimationFrame(run)
    }
  }
  const run = (now: number): void => {
    frame = 0
    if (!ctx || stopped) {
      return
    }
    const elapsed = Math.min(50, now - last)
    last = now
    const ratio = window.devicePixelRatio || 1
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    const moving = draw(ctx, now, still ? 1000 : elapsed)
    clearTimeout(rest)
    if (moving && !still) {
      kick()
    } else if (!still && document.visibilityState === 'visible') {
      rest = setTimeout(kick, idleMs)
    }
  }
  const observer = new ResizeObserver(() => {
    const { width, height } = canvas.getBoundingClientRect()
    if (width > 0) {
      const ratio = window.devicePixelRatio || 1
      canvas.width = width * ratio
      canvas.height = height * ratio
      onSize(width, height)
      kick()
    }
  })
  observer.observe(canvas)
  document.addEventListener('visibilitychange', kick)
  return {
    kick,
    stop: () => {
      stopped = true
      cancelAnimationFrame(frame)
      clearTimeout(rest)
      observer.disconnect()
      document.removeEventListener('visibilitychange', kick)
    }
  }
}
