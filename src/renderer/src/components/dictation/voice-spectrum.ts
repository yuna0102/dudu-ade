const SMOOTHING = 0.55
let analyser: AnalyserNode | null = null
let bins = new Uint8Array(0)

/** Lets a drawing read the microphone every frame; the dictation meter alone changes only a few times a second. */
export function watchVoice(context: AudioContext, source: AudioNode): void {
  analyser = context.createAnalyser?.() ?? null
  if (analyser) {
    analyser.fftSize = 1024
    analyser.smoothingTimeConstant = SMOOTHING
    source.connect(analyser)
    bins = new Uint8Array(analyser.frequencyBinCount)
  }
}

export type VoiceBands = { low: number; mid: number; high: number; bins: Uint8Array; hertz: number }

/** How loud the low, middle and high parts of the voice are now, 0 to 1; null while no microphone is open. */
export function readVoice(): VoiceBands | null {
  if (!analyser || analyser.context.state !== 'running') {
    return null
  }
  analyser.getByteFrequencyData(bins)
  const hertz = analyser.context.sampleRate / analyser.fftSize
  const loud = (from: number, to: number): number => {
    const [first, last] = [Math.floor(from / hertz), Math.ceil(to / hertz)]
    let sum = 0
    for (let index = first; index < last; index += 1) {
      sum += bins[index] ?? 0
    }
    // Room noise sits low in every bin; it must not move anything.
    return Math.min(1, Math.max(0, sum / (last - first) / 255 - 0.16) * 1.6)
  }
  return { low: loud(80, 400), mid: loud(400, 1800), high: loud(1800, 6000), bins, hertz }
}
