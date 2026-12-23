import { chmodSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { AppleDictationSession } from './apple-dictation'

/** A stand-in for the macOS helper: speaks the same lines without a microphone or an engine. */
function helper(body: string): string {
  const path = join(mkdtempSync(join(tmpdir(), 'dictation-')), 'helper')
  writeFileSync(path, `#!/bin/sh\n${body}\n`)
  chmodSync(path, 0o755)
  return path
}

describe.skipIf(process.platform === 'win32')('AppleDictationSession', () => {
  it('passes on what is heard and ends with the whole sentence', async () => {
    const partial = vi.fn()
    const broken = vi.fn()
    const session = new AppleDictationSession(
      helper(
        `echo '{"type":"ready"}'; echo '{"type":"partial","text":"일정"}'; cat >/dev/null; echo '{"type":"final","text":"일정 정리해 줘"}'`
      ),
      undefined,
      partial,
      broken
    )
    await session.ready()
    session.feedAudio(new Float32Array(1600), 16_000)
    await expect(session.finish()).resolves.toBe('일정 정리해 줘')
    expect(partial).toHaveBeenCalledWith('일정')
    expect(broken).not.toHaveBeenCalled()
  })

  it('tells the user in their words why it could not start', async () => {
    const session = new AppleDictationSession(
      helper(`echo '{"type":"error","error":"language-not-supported"}'; exit 1`),
      undefined,
      vi.fn(),
      vi.fn()
    )
    await expect(session.ready()).rejects.toThrow('지원하지 않는 언어')
  })

  it('reports a helper that dies while the user speaks', async () => {
    const broken = vi.fn()
    const session = new AppleDictationSession(
      helper(`echo '{"type":"ready"}'; sleep 0.1; exit 3`),
      undefined,
      vi.fn(),
      broken
    )
    await session.ready()
    await vi.waitFor(() => expect(broken).toHaveBeenCalledTimes(1))
  })
})
