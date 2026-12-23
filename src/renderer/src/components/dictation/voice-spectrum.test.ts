import { expect, it, vi } from 'vitest'
import { readVoice, watchVoice } from './voice-spectrum'

it('tells low sounds from high ones and stops with the microphone', () => {
  const context = { state: 'running', sampleRate: 48_000 }
  const analyser = {
    context,
    fftSize: 0,
    frequencyBinCount: 512,
    // Bins are about 47 Hz wide: a hum around 80 to 400 Hz over quiet room noise.
    getByteFrequencyData: (into: Uint8Array) => into.fill(30).fill(200, 1, 9)
  }
  const source = { connect: vi.fn() }
  expect(readVoice()).toBeNull()
  watchVoice(
    { createAnalyser: () => analyser } as unknown as AudioContext,
    source as unknown as AudioNode
  )
  expect(source.connect).toHaveBeenCalledWith(analyser)
  const heard = readVoice()
  expect(heard?.low).toBeGreaterThan(0.8)
  expect(heard?.high).toBe(0)
  context.state = 'closed'
  expect(readVoice()).toBeNull()
})
