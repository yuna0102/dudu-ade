import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { release } from 'node:os'
import { dirname, join } from 'node:path'
import { resampleToRate } from './stt-audio-resample'

export const APPLE_SPEECH_MODEL_ID = 'apple-speech'
const EXECUTABLE = 'dudu-dictation'
const RATE = 16_000
/** The first use of a language may wait for macOS to fetch its files. */
const START_TIMEOUT_MS = 120_000
const FINISH_TIMEOUT_MS = 10_000
const ERRORS: Record<string, string> = {
  'language-not-supported': 'macOS 받아쓰기가 지원하지 않는 언어입니다',
  'language-download-failed':
    'macOS 음성 파일을 받지 못했습니다. 인터넷 연결을 확인한 뒤 다시 눌러 주세요',
  'not-available': '이 맥에서는 macOS 받아쓰기를 쓸 수 없습니다'
}

/** Beside the app's own program, or in the source folder while developing. Null where macOS is too old. */
export function appleDictationPath(): string | null {
  // Darwin 25 is macOS 26, the first with this engine.
  if (process.platform !== 'darwin' || Number.parseInt(release(), 10) < 25) {
    return null
  }
  return (
    [
      join(dirname(process.execPath), EXECUTABLE),
      join(__dirname, '../../native/dudu-dictation/.build/release', EXECUTABLE)
    ].find((path) => existsSync(path)) ?? null
  )
}

/** Words the engine should expect, from the hotword file the other engines read (`word :2.0`). */
function expectedWords(path: string | undefined): string[] {
  try {
    return path
      ? readFileSync(path, 'utf8')
          .split('\n')
          .map((line) => line.replace(/\s*:[\d.]+$/, '').trim())
          .filter(Boolean)
          .slice(0, 100)
      : []
  } catch {
    return []
  }
}

type Message = { type?: string; text?: string; error?: string }

/** One dictation through the engine built into macOS. The sound never leaves this Mac. */
export class AppleDictationSession {
  private readonly child: ChildProcessWithoutNullStreams
  private readonly started = Promise.withResolvers<void>()
  private readonly ended = Promise.withResolvers<string>()
  private rest = ''
  private stopped = false

  constructor(
    path: string,
    hotwordsFilePath: string | undefined,
    private readonly onPartial: (text: string) => void,
    /** It broke while the user was still speaking. */
    private readonly onBroken: (error: Error) => void
  ) {
    this.child = spawn(
      path,
      expectedWords(hotwordsFilePath).map((word) => `--word=${word}`)
    )
    this.child.stdin.on('error', () => undefined)
    this.child.stdout.setEncoding('utf8')
    this.child.stdout.on('data', (chunk: string) => this.read(chunk))
    this.child.stderr.resume()
    this.child.on('error', (error) => this.fail(error))
    this.child.on('close', () => this.fail(new Error('macOS 받아쓰기가 멈췄습니다')))
    this.started.promise.catch(() => undefined)
    this.ended.promise.catch(() => undefined)
  }

  async ready(): Promise<void> {
    const timer = setTimeout(
      () => this.fail(new Error('macOS 받아쓰기가 시작되지 않았습니다. 다시 눌러 주세요')),
      START_TIMEOUT_MS
    )
    try {
      await this.started.promise
    } catch (error) {
      this.cancel()
      throw error
    } finally {
      clearTimeout(timer)
    }
  }

  feedAudio(samples: Float32Array, sampleRate: number): void {
    if (this.stopped) {
      return
    }
    const sound = resampleToRate(samples, sampleRate, RATE)
    this.child.stdin.write(Buffer.from(new Float32Array(sound).buffer))
  }

  async finish(): Promise<string> {
    this.stopped = true
    this.child.stdin.end()
    const timer = setTimeout(
      () => this.fail(new Error('macOS 받아쓰기가 답하지 않았습니다. 다시 눌러 주세요')),
      FINISH_TIMEOUT_MS
    )
    try {
      return await this.ended.promise
    } finally {
      clearTimeout(timer)
      this.cancel()
    }
  }

  cancel(): void {
    this.stopped = true
    this.child.kill()
  }

  private fail(error: Error): void {
    this.started.reject(error)
    this.ended.reject(error)
    if (!this.stopped) {
      this.stopped = true
      this.onBroken(error)
    }
  }

  private read(chunk: string): void {
    const lines = (this.rest + chunk).split('\n')
    this.rest = lines.pop() ?? ''
    for (const line of lines) {
      let message: Message
      try {
        message = JSON.parse(line) as Message
      } catch {
        continue
      }
      if (message.type === 'ready') {
        this.started.resolve()
      } else if (message.type === 'partial' && message.text) {
        this.onPartial(message.text)
      } else if (message.type === 'final') {
        this.ended.resolve(message.text ?? '')
      } else if (message.type === 'error') {
        this.fail(new Error(ERRORS[message.error ?? ''] ?? 'macOS 받아쓰기에 문제가 생겼습니다'))
      }
    }
  }
}
