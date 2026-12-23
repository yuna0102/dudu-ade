export const COLS = 85
export const ROWS = 36

export type Water = {
  /** How high each dot stands, and how fast it moves. */
  height: Float32Array
  speed: Float32Array
  push: (col: number, row: number, force: number, wide: number) => void
  flow: () => void
}

/** The sea's own movement, without any drawing. */
export function createWater(): Water {
  const height = new Float32Array(COLS * ROWS)
  const speed = new Float32Array(COLS * ROWS)

  const push = (col: number, row: number, force: number, wide: number): void => {
    const reach = Math.ceil(wide * 2)
    for (
      let r = Math.max(1, Math.floor(row - reach));
      r < Math.min(ROWS - 1, row + reach);
      r += 1
    ) {
      for (
        let c = Math.max(1, Math.floor(col - reach * 1.6));
        c < Math.min(COLS - 1, col + reach * 1.6);
        c += 1
      ) {
        const far = ((c - col) / 1.6) ** 2 + (r - row) ** 2
        speed[r * COLS + c] += force * Math.exp(-far / (wide * wide))
      }
    }
  }
  /** Each dot follows the average of its neighbours, so a push spreads as a ring and fades. */
  const flow = (): void => {
    for (let r = 1; r < ROWS - 1; r += 1) {
      for (let c = 1; c < COLS - 1; c += 1) {
        const at = r * COLS + c
        const around =
          (height[at - 1] + height[at + 1] + height[at - COLS] + height[at + COLS]) / 4 - height[at]
        speed[at] = (speed[at] + around * 0.52) * 0.978
      }
    }
    for (let at = 0; at < height.length; at += 1) {
      height[at] = (height[at] + speed[at]) * 0.995
    }
  }
  return { height, speed, push, flow }
}
