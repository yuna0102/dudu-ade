const FONT = '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", sans-serif'
const MAX_DOTS = 2600
/** Older words leave as new ones come; two lines stay readable as dots. */
const MAX_LETTERS = 34

/** The end of what was said, broken into at most two lines between words. */
export function wordLines(said: string, perLine = 17): string[] {
  const words = said.trim().split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let line = ''
  for (const word of words.toReversed()) {
    const longer = line ? `${word} ${line}` : word
    if (line && longer.length > perLine) {
      lines.unshift(line)
      line = ''
      if (lines.length === 2) {
        return lines
      }
      line = word
    } else {
      line = longer
    }
  }
  return (line ? [line, ...lines] : lines).slice(-2).map((entry) => entry.slice(-MAX_LETTERS))
}

type Mote = { x: number; y: number; toX: number; toY: number; leaving: boolean; own: number }

export type VoiceWords = {
  say: (text: string) => void
  /** Draws the words and moves their dots; true while something still moves or shows. */
  draw: (ctx: CanvasRenderingContext2D, time: number, level: number) => boolean
  resize: (w: number, h: number, shore: number) => void
}

/** What is being said, written in dots that rise from the sea and tremble with the voice. */
export function createVoiceWords(): VoiceWords {
  const paper = document.createElement('canvas')
  let size = { w: 0, h: 0, shore: 0 }
  let motes: Mote[] = []
  let text = ''
  let grain = 3

  const targets = (): { x: number; y: number }[] => {
    const lines = wordLines(text)
    const pen = paper.getContext('2d', { willReadFrequently: true })
    if (lines.length === 0 || !pen || size.w === 0) {
      return []
    }
    const longest = Math.max(...lines.map((line) => line.length))
    const px = Math.max(26, Math.min(76, (size.w * 0.86) / Math.max(6, longest), size.shore * 0.24))
    paper.width = Math.ceil(size.w)
    paper.height = Math.ceil(px * 1.3 * lines.length)
    pen.font = `700 ${px}px ${FONT}`
    pen.textAlign = 'center'
    pen.textBaseline = 'middle'
    lines.forEach((line, index) => pen.fillText(line, size.w / 2, px * 1.3 * (index + 0.5)))
    const { data } = pen.getImageData(0, 0, paper.width, paper.height)
    const top = size.shore * 0.42 - paper.height / 2
    for (grain = Math.max(2, Math.round(px / 20)); ; grain += 1) {
      const found: { x: number; y: number }[] = []
      for (let x = 0; x < paper.width; x += grain) {
        for (let y = 0; y < paper.height; y += grain) {
          if (data[(y * paper.width + x) * 4 + 3] > 130) {
            found.push({ x, y: top + y })
          }
        }
      }
      if (found.length <= MAX_DOTS) {
        return found
      }
    }
  }

  const aim = (): void => {
    const places = targets()
    const staying = motes.filter((mote) => !mote.leaving)
    motes = [...motes.filter((mote) => mote.leaving), ...staying]
    // Left to right on both sides, so a letter keeps most of its dots when the line grows.
    staying.sort((a, b) => a.toX - b.toX)
    places.forEach((place, index) => {
      const mote = staying[index]
      if (mote) {
        mote.toX = place.x
        mote.toY = place.y
      } else {
        motes.push({
          x: place.x + (Math.random() - 0.5) * size.w * 0.3,
          y: size.shore + Math.random() * size.h * 0.3,
          toX: place.x,
          toY: place.y,
          leaving: false,
          own: Math.random()
        })
      }
    })
    for (const mote of staying.slice(places.length)) {
      mote.leaving = true
      mote.toX = mote.x + (Math.random() - 0.5) * 160
      mote.toY = size.shore + 20 + Math.random() * 60
    }
  }

  return {
    say: (next) => {
      if (next !== text) {
        text = next
        aim()
      }
    },
    resize: (w, h, shore) => {
      size = { w, h, shore }
      aim()
    },
    draw: (ctx, time, level) => {
      if (motes.length === 0) {
        return false
      }
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches
      ctx.globalCompositeOperation = 'source-over'
      for (const mote of motes) {
        // Quick enough to settle before the next word, or nothing can be read while speaking.
        const ease = still ? 1 : 0.3 + mote.own * 0.15
        mote.x += (mote.toX - mote.x) * ease
        mote.y += (mote.toY - mote.y) * ease
        const sway = still ? 0 : Math.sin(mote.x * 0.03 + time * 7) * level * 2
        const far = Math.abs(mote.toY - mote.y)
        ctx.globalAlpha = mote.leaving ? Math.min(1, far / 90) : Math.max(0.25, 1 - far / 260)
        ctx.fillStyle = mote.own > 0.82 ? '#ffffff' : mote.own > 0.4 ? '#c9d9ff' : '#9dbaff'
        const side = grain * (0.72 + level * 0.35 * mote.own)
        ctx.fillRect(mote.x - side / 2, mote.y + sway - side / 2, side, side)
      }
      ctx.globalAlpha = 1
      motes = motes.filter((mote) => !mote.leaving || Math.abs(mote.toY - mote.y) > 3)
      return motes.length > 0
    }
  }
}
