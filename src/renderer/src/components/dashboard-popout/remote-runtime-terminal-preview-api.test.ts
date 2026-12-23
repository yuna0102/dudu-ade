// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from 'vitest'
import type { RemoteRuntimeMultiplexedTerminalCallbacks } from '@/runtime/remote-runtime-terminal-multiplexer-types'
import type { TerminalPreviewDataPayload } from '../../../../shared/terminal-preview'

type Subscription = {
  environmentId: string
  terminal: string
  clientId: string
  inputSessionId: string | undefined
  passiveView: boolean | undefined
  scrollbackRows: number | undefined
  callbacks: RemoteRuntimeMultiplexedTerminalCallbacks
  stream: {
    sendInput: ReturnType<typeof vi.fn>
    claimViewport: ReturnType<typeof vi.fn>
    serializeBufferOutcome: ReturnType<typeof vi.fn>
    close: ReturnType<typeof vi.fn>
    acknowledgesInput: () => boolean
    inputLedgerId: () => string | null
  }
}

const harness = vi.hoisted(() => {
  const subscriptions: Subscription[] = []
  return { subscriptions, ledger: 'ledger-1', refuse: false, unsent: vi.fn() }
})

vi.mock('@/runtime/remote-runtime-terminal-multiplexer', () => ({
  getRemoteRuntimeTerminalMultiplexer: (environmentId: string) => ({
    subscribeTerminal: async (args: {
      terminal: string
      client: { id: string }
      inputSessionId?: string
      passiveView?: boolean
      scrollbackRows?: number
      callbacks: RemoteRuntimeMultiplexedTerminalCallbacks
    }) => {
      if (harness.refuse) {
        throw new Error('offline')
      }
      const stream = {
        sendInput: vi.fn(() => true),
        claimViewport: vi.fn(() => true),
        serializeBufferOutcome: vi.fn(),
        close: vi.fn(),
        acknowledgesInput: () => true,
        inputLedgerId: () => harness.ledger
      }
      harness.subscriptions.push({
        environmentId,
        terminal: args.terminal,
        clientId: args.client.id,
        inputSessionId: args.inputSessionId,
        passiveView: args.passiveView,
        scrollbackRows: args.scrollbackRows,
        callbacks: args.callbacks,
        stream
      })
      return stream
    }
  })
}))

vi.mock('./report-unsent-input', () => ({ reportUnsentInput: harness.unsent }))

import { deliverTerminalDataWithDeferredCredit } from '@/lib/pane-manager/terminal-delivery-credit'
import {
  createRemoteRuntimeTerminalPreview,
  type TerminalPreviewClient,
  type TerminalPreviewConnection
} from './remote-runtime-terminal-preview-api'

let api: TerminalPreviewClient = createRemoteRuntimeTerminalPreview()

const PTY = 'remote:env-a@@term-1'

async function openPreview(): Promise<{
  sub: Subscription
  payloads: TerminalPreviewDataPayload[]
}> {
  const payloads: TerminalPreviewDataPayload[] = []
  api.onData((payload) => payloads.push(payload))
  const connecting = api.connect(PTY, { scrollbackRows: 24 })
  await vi.waitFor(() => expect(harness.subscriptions).toHaveLength(1))
  const sub = harness.subscriptions[0]!
  sub.callbacks.onSnapshot('screen', { cols: 90, rows: 30, seq: 10 })
  await expect(connecting).resolves.toEqual({
    snapshot: expect.objectContaining({ data: 'screen', cols: 90, rows: 30, seq: 10 }),
    replay: []
  })
  return { sub, payloads }
}

describe('createRemoteRuntimeTerminalPreview', () => {
  afterEach(() => {
    void api.unsubscribe(PTY)
    api = createRemoteRuntimeTerminalPreview()
    harness.subscriptions.length = 0
    harness.ledger = 'ledger-1'
    harness.refuse = false
    vi.useRealTimers()
  })

  it('refuses an id without its owning host instead of guessing one', async () => {
    await expect(api.connect('remote:term-1')).resolves.toEqual({ snapshot: null, replay: [] })
    expect(harness.subscriptions).toHaveLength(0)
  })

  it('refreshes on the same stream and replays only output past the snapshot', async () => {
    const { sub, payloads } = await openPreview()
    let answer: (value: unknown) => void = () => {}
    sub.stream.serializeBufferOutcome.mockReturnValue(new Promise((resolve) => (answer = resolve)))

    const refreshing = api.connect(PTY, { scrollbackRows: 24 })
    sub.callbacks.onData('covered', { seq: 20 })
    sub.callbacks.onData('after', { seq: 25 })
    answer({
      availability: { kind: 'snapshot' },
      snapshot: { data: 'fresh', cols: 90, rows: 30, seq: 20 }
    })

    await expect(refreshing).resolves.toEqual({
      snapshot: expect.objectContaining({ data: 'fresh', seq: 20 }),
      replay: [{ data: 'after', mode: 'live' }]
    })
    expect(sub.stream.serializeBufferOutcome).toHaveBeenCalledWith({ scrollbackRows: 24 })
    expect(harness.subscriptions).toHaveLength(1)
    expect(payloads).toEqual([])
  })

  it('drops covered output the host forwards after a requested snapshot and slices a straddler', async () => {
    const { sub, payloads } = await openPreview()
    sub.stream.serializeBufferOutcome.mockResolvedValue({
      availability: { kind: 'snapshot' },
      snapshot: { data: 'fresh', cols: 90, rows: 30, seq: 20 }
    })
    await expect(api.connect(PTY)).resolves.toMatchObject({ replay: [] })

    // A tagged reply is followed by every chunk the host buffered, covered ones included.
    sub.callbacks.onData('old', { seq: 18, rawLength: 3 })
    sub.callbacks.onData('ABCDE', { seq: 23, rawLength: 5 })
    sub.callbacks.onData('next', { seq: 27, rawLength: 4 })
    expect(payloads).toEqual([
      { type: 'data', ptyId: PTY, data: 'CDE', bytes: 3 },
      { type: 'data', ptyId: PTY, data: 'next', bytes: 4 }
    ])
  })

  it('returns transport credit only once the preview has parsed the chunk', async () => {
    const { sub } = await openPreview()
    const credit = vi.fn()
    deliverTerminalDataWithDeferredCredit(credit, () =>
      sub.callbacks.onData('live', { seq: 14, rawLength: 4 })
    )
    expect(credit).not.toHaveBeenCalled()

    await api.ack(PTY, 4)
    expect(credit).toHaveBeenCalledTimes(1)
  })

  it('returns held credit when the preview closes', async () => {
    const { sub } = await openPreview()
    const credit = vi.fn()
    deliverTerminalDataWithDeferredCredit(credit, () => sub.callbacks.onData('live', { seq: 14 }))

    await api.unsubscribe(PTY)
    expect(credit).toHaveBeenCalledTimes(1)
  })

  it('asks for a repaint when the grid changes, not when the same grid is re-announced', async () => {
    const { sub, payloads } = await openPreview()
    await expect(api.fit(PTY, 120, 40)).resolves.toEqual({ cols: 120, rows: 40 })
    expect(sub.stream.claimViewport).toHaveBeenCalledWith(120, 40)

    sub.callbacks.onFitOverrideChanged?.({ mode: 'remote-desktop-fit', cols: 90, rows: 30 })
    expect(payloads).toEqual([])
    sub.callbacks.onFitOverrideChanged?.({ mode: 'remote-desktop-fit', cols: 120, rows: 40 })
    expect(payloads).toEqual([{ type: 'resync', ptyId: PTY }])
  })

  it('reports an ended stream as unavailable on the next connect', async () => {
    const { sub, payloads } = await openPreview()
    sub.callbacks.onEnd?.('exited')
    expect(payloads).toEqual([{ type: 'resync', ptyId: PTY }])

    await expect(api.connect(PTY)).resolves.toEqual({ snapshot: null, replay: [] })
    expect(sub.stream.close).toHaveBeenCalled()
  })

  it('reopens after loss of contact rather than calling the pane gone', async () => {
    const { sub } = await openPreview()
    sub.callbacks.onTransportClose?.({ recoverable: true })

    const reopening = api.connect(PTY)
    await vi.waitFor(() => expect(harness.subscriptions).toHaveLength(2))
    harness.subscriptions[1]!.callbacks.onSnapshot('again', { cols: 90, rows: 30, seq: 3 })
    await expect(reopening).resolves.toMatchObject({ snapshot: { data: 'again' } })
    expect(sub.stream.serializeBufferOutcome).not.toHaveBeenCalled()
  })

  it('closes the host stream on unsubscribe so its viewport claim is released', async () => {
    const { sub } = await openPreview()
    await api.unsubscribe(PTY)
    expect(sub.stream.close).toHaveBeenCalledTimes(1)
    await expect(api.input(PTY, 'x')).resolves.toBe(false)
  })

  const SCREEN = { cols: 90, rows: 30, seq: 11 }

  /** Loses the link, lets the client dial again and shows the first screen of the new stream. */
  async function dropAndReturn(sub: Subscription, away: number): Promise<Subscription> {
    const before = harness.subscriptions.length
    sub.callbacks.onTransportClose?.({ recoverable: true })
    await vi.advanceTimersByTimeAsync(away)
    expect(harness.subscriptions.length).toBeGreaterThan(before)
    const next = harness.subscriptions.at(-1)!
    next.callbacks.onSnapshot('again', SCREEN)
    await vi.advanceTimersByTimeAsync(0)
    return next
  }

  function watchConnection(): TerminalPreviewConnection[] {
    const seen: TerminalPreviewConnection[] = []
    api.onConnection!((connection) => seen.push(connection))
    return seen
  }

  it('sequences input so the host can apply a replay only once', async () => {
    const { sub } = await openPreview()
    await api.input(PTY, 'ls')
    expect(sub.inputSessionId).toBeTruthy()
    expect(sub.stream.sendInput).toHaveBeenLastCalledWith('ls', 1)
  })

  it('sends what was typed during a short outage, in order and once', async () => {
    const { sub } = await openPreview()
    vi.useFakeTimers()
    sub.callbacks.onTransportClose?.({ recoverable: true })
    await expect(api.input(PTY, 'a')).resolves.toBe(true)
    await expect(api.input(PTY, 'b\r')).resolves.toBe(true)
    await vi.advanceTimersByTimeAsync(1_000)
    const next = harness.subscriptions[1]!
    expect(next.stream.sendInput).not.toHaveBeenCalled()
    next.callbacks.onSnapshot('again', { ...SCREEN, seq: 10 })
    await vi.advanceTimersByTimeAsync(0)
    expect(next.stream.sendInput.mock.calls).toEqual([['ab', 1]])
    // A key typed before the Enter went out waits its turn behind it.
    await api.input(PTY, 'c')
    await vi.advanceTimersByTimeAsync(1_000)
    expect(next.stream.sendInput.mock.calls).toEqual([
      ['ab', 1],
      ['\r', 2],
      ['c', 3]
    ])
  })

  it('asks before an Enter typed while away reaches a screen that changed meanwhile', async () => {
    const { sub } = await openPreview()
    const seen = watchConnection()
    vi.useFakeTimers()
    sub.callbacks.onTransportClose?.({ recoverable: true })
    await api.input(PTY, 'y\r')
    await vi.advanceTimersByTimeAsync(1_000)
    const next = harness.subscriptions[1]!
    next.callbacks.onSnapshot('Delete all files? [y/n]', SCREEN)
    await vi.advanceTimersByTimeAsync(1_000)
    expect(next.stream.sendInput).not.toHaveBeenCalled()
    expect(seen.at(-1)).toMatchObject({ heldChars: 2, needsDecision: true })
  })

  it('still types plain text by itself after the screen changed', async () => {
    const { sub } = await openPreview()
    vi.useFakeTimers()
    sub.callbacks.onTransportClose?.({ recoverable: true })
    await api.input(PTY, '안녕')
    await vi.advanceTimersByTimeAsync(1_000)
    const next = harness.subscriptions[1]!
    next.callbacks.onSnapshot('again', SCREEN)
    await vi.advanceTimersByTimeAsync(0)
    expect(next.stream.sendInput.mock.calls).toEqual([['안녕', 1]])
  })

  it('keeps a pasted block whole and sends its Enter apart', async () => {
    const { sub } = await openPreview()
    vi.useFakeTimers()
    const paste = '\x1b[200~one\rtwo\x1b[201~'
    sub.callbacks.onTransportClose?.({ recoverable: true })
    await api.input(PTY, `${paste}\r`)
    await vi.advanceTimersByTimeAsync(1_000)
    const next = harness.subscriptions[1]!
    next.callbacks.onSnapshot('again', { ...SCREEN, seq: 10 })
    await vi.advanceTimersByTimeAsync(1_000)
    expect(next.stream.sendInput.mock.calls.map(([text]) => text)).toEqual([paste, '\r'])
  })

  it('does not replay an old unconfirmed Enter onto a changed screen', async () => {
    const { sub } = await openPreview()
    const seen = watchConnection()
    vi.useFakeTimers()
    await api.input(PTY, 'y\r')
    harness.refuse = true
    sub.callbacks.onTransportClose?.({ recoverable: true })
    await vi.advanceTimersByTimeAsync(6_000)
    harness.refuse = false
    await vi.advanceTimersByTimeAsync(4_000)
    const next = harness.subscriptions[1]!
    next.callbacks.onSnapshot('again', SCREEN)
    await vi.advanceTimersByTimeAsync(0)
    expect(next.stream.sendInput).not.toHaveBeenCalled()
    expect(seen.at(-1)).toMatchObject({ unconfirmedChars: 2 })
  })

  it('leaves terminal queries to the host and asks only for the history it shows', async () => {
    const { sub } = await openPreview()
    expect(sub).toMatchObject({ passiveView: true, scrollbackRows: 24 })
  })

  it('repaints from the reopened screen without fetching it twice, unless newer output came', async () => {
    const { sub } = await openPreview()
    vi.useFakeTimers()
    const next = await dropAndReturn(sub, 1_000)
    await expect(api.connect(PTY)).resolves.toMatchObject({ snapshot: { data: 'again' } })
    expect(next.stream.serializeBufferOutcome).not.toHaveBeenCalled()

    const third = await dropAndReturn(next, 1_000)
    third.callbacks.onData('newer', { seq: 16 })
    third.stream.serializeBufferOutcome.mockResolvedValue({
      availability: { kind: 'snapshot' },
      snapshot: { data: 'fresh', cols: 90, rows: 30, seq: 16 }
    })
    await expect(api.connect(PTY)).resolves.toMatchObject({ snapshot: { data: 'fresh' } })
  })

  it('takes no typing while a phone holds the keyboard, and says so', async () => {
    const { sub } = await openPreview()
    const seen = watchConnection()
    sub.callbacks.onDriverChanged?.({ kind: 'mobile', clientId: 'phone' })
    await expect(api.input(PTY, 'x')).resolves.toBe(false)
    expect(sub.stream.sendInput).not.toHaveBeenCalled()
    expect(seen.at(-1)).toMatchObject({ phoneTyping: true })
    sub.callbacks.onDriverChanged?.({ kind: 'desktop' })
    await expect(api.input(PTY, 'x')).resolves.toBe(true)
  })

  it('replays an unacknowledged send under its own number', async () => {
    const { sub } = await openPreview()
    vi.useFakeTimers()
    await api.input(PTY, 'x')
    const next = await dropAndReturn(sub, 1_000)
    expect(next.inputSessionId).toBe(sub.inputSessionId)
    expect(next.stream.sendInput.mock.calls).toEqual([['x', 1]])
  })

  it('asks before sending input typed more than 30 seconds ago', async () => {
    const { sub } = await openPreview()
    const seen = watchConnection()
    vi.useFakeTimers()
    harness.refuse = true
    sub.callbacks.onTransportClose?.({ recoverable: true })
    await api.input(PTY, 'yes\r')
    await vi.advanceTimersByTimeAsync(40_000)
    harness.refuse = false
    await vi.advanceTimersByTimeAsync(30_000)
    const next = harness.subscriptions[1]!
    next.callbacks.onSnapshot('again', SCREEN)
    await vi.advanceTimersByTimeAsync(0)
    expect(next.stream.sendInput).not.toHaveBeenCalled()
    expect(seen.at(-1)).toMatchObject({ state: 'live', heldChars: 4, needsDecision: true })

    api.resolveHeldInput!('send')
    await vi.advanceTimersByTimeAsync(1_000)
    expect(next.stream.sendInput.mock.calls).toEqual([
      ['yes', 1],
      ['\r', 2]
    ])
    expect(seen.at(-1)).toMatchObject({ heldChars: 0, needsDecision: false })
  })

  it('drops held input on request without sending it', async () => {
    const { sub } = await openPreview()
    vi.useFakeTimers()
    harness.ledger = 'ledger-2'
    sub.callbacks.onTransportClose?.({ recoverable: true })
    await api.input(PTY, 'rm')
    await vi.advanceTimersByTimeAsync(1_000)
    const next = harness.subscriptions[1]!
    next.callbacks.onSnapshot('again', SCREEN)
    await vi.advanceTimersByTimeAsync(0)
    api.resolveHeldInput!('discard')
    await api.input(PTY, 'k')
    expect(next.stream.sendInput.mock.calls.map(([text]) => text)).toEqual(['k'])
  })

  it('never repeats a send after the host app restarted, and says so', async () => {
    const { sub } = await openPreview()
    const seen = watchConnection()
    vi.useFakeTimers()
    await api.input(PTY, 'deploy\r')
    harness.ledger = 'ledger-2'
    const next = await dropAndReturn(sub, 1_000)
    expect(next.stream.sendInput).not.toHaveBeenCalled()
    expect(seen.at(-1)).toMatchObject({ unconfirmedChars: 7 })
  })

  it('keeps trying while the host is out of reach and reports it as a lost link', async () => {
    const { sub, payloads } = await openPreview()
    const seen = watchConnection()
    vi.useFakeTimers()
    harness.refuse = true
    sub.callbacks.onTransportClose?.({ recoverable: true })
    await vi.advanceTimersByTimeAsync(10 * 60_000)
    await expect(api.connect(PTY)).resolves.toMatchObject({ snapshot: null, unreachable: true })
    expect(seen.at(-1)).toMatchObject({ state: 'recovering' })
    harness.refuse = false
    await vi.advanceTimersByTimeAsync(30_000)
    expect(harness.subscriptions).toHaveLength(2)
    payloads.length = 0
    harness.subscriptions[1]!.callbacks.onSnapshot('again', SCREEN)
    await vi.advanceTimersByTimeAsync(0)
    expect(payloads).toEqual([{ type: 'resync', ptyId: PTY }])
    expect(seen.at(-1)).toMatchObject({ state: 'live' })
  })

  it('dials within a second when the network returns', async () => {
    const { sub } = await openPreview()
    vi.useFakeTimers()
    harness.refuse = true
    sub.callbacks.onTransportClose?.({ recoverable: true })
    await vi.advanceTimersByTimeAsync(20_000)
    harness.refuse = false
    window.dispatchEvent(new Event('online'))
    await vi.advanceTimersByTimeAsync(1_000)
    expect(harness.subscriptions).toHaveLength(2)
  })

  it('leaves the size alone after a lost link, so waking this Mac does not shrink the other', async () => {
    const { sub } = await openPreview()
    await api.fit(PTY, 120, 40)
    vi.useFakeTimers()
    const next = await dropAndReturn(sub, 1_000)
    expect(next.stream.claimViewport).not.toHaveBeenCalled()
  })

  it('keeps typing after a link lost while a phone held the keyboard', async () => {
    const { sub } = await openPreview()
    sub.callbacks.onDriverChanged?.({ kind: 'mobile', clientId: 'phone' })
    vi.useFakeTimers()
    sub.callbacks.onTransportClose?.({ recoverable: true })
    await expect(api.input(PTY, 'x')).resolves.toBe(true)
  })

  it('hands back typing that never went out when the view closes', async () => {
    const { sub } = await openPreview()
    vi.useFakeTimers()
    sub.callbacks.onTransportClose?.({ recoverable: true })
    await api.input(PTY, 'half a thought')
    await api.unsubscribe(PTY)
    expect(harness.unsent).toHaveBeenLastCalledWith({
      heldText: 'half a thought',
      unconfirmedChars: 0
    })
  })

  it('still asks after a second outage cut a send in half', async () => {
    const { sub } = await openPreview()
    vi.useFakeTimers()
    sub.callbacks.onTransportClose?.({ recoverable: true })
    await api.input(PTY, 'abc\rdef')
    await vi.advanceTimersByTimeAsync(1_000)
    const next = harness.subscriptions[1]!
    next.callbacks.onSnapshot('again', { ...SCREEN, seq: 10 })
    await vi.advanceTimersByTimeAsync(0)
    expect(next.stream.sendInput.mock.calls.map(([text]) => text)).toEqual(['abc'])
    next.callbacks.onInputAck?.(1, 'applied')
    const third = await (async () => {
      next.callbacks.onTransportClose?.({ recoverable: true })
      await vi.advanceTimersByTimeAsync(1_000)
      const stream = harness.subscriptions[2]!
      stream.callbacks.onSnapshot('again', { ...SCREEN, seq: 10 })
      await vi.advanceTimersByTimeAsync(1_000)
      return stream
    })()
    expect(third.stream.sendInput).not.toHaveBeenCalled()
  })

  it('treats an unverifiable end as a lost link and a stale handle as gone', async () => {
    const { sub, payloads } = await openPreview()
    vi.useFakeTimers()
    sub.callbacks.onEnd?.('unverifiable')
    expect(payloads).toEqual([])
    await vi.advanceTimersByTimeAsync(1_000)
    harness.subscriptions[1]!.callbacks.onError?.('terminal_handle_stale')
    expect(payloads).toEqual([{ type: 'resync', ptyId: PTY }])
    await expect(api.connect(PTY)).resolves.toEqual({ snapshot: null, replay: [] })
  })

  it('leaves another card on the same terminal connected when one closes', async () => {
    const { sub } = await openPreview()
    const other = createRemoteRuntimeTerminalPreview()
    const connecting = other.connect(PTY)
    await vi.waitFor(() => expect(harness.subscriptions).toHaveLength(2))
    harness.subscriptions[1]!.callbacks.onSnapshot('screen', SCREEN)
    await connecting
    await other.unsubscribe(PTY)
    expect(sub.stream.close).not.toHaveBeenCalled()
    await api.input(PTY, 'x')
    expect(sub.stream.sendInput).toHaveBeenCalled()
  })

  it('stops dialing once the card closes', async () => {
    const { sub } = await openPreview()
    vi.useFakeTimers()
    sub.callbacks.onTransportClose?.({ recoverable: true })
    await api.unsubscribe(PTY)
    await vi.advanceTimersByTimeAsync(120_000)
    expect(harness.subscriptions).toHaveLength(1)
  })
})
