// @vitest-environment happy-dom

import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const rpc = vi.hoisted(() => ({ call: vi.fn() }))
vi.mock('@/runtime/runtime-rpc-client', () => ({ callRuntimeRpc: rpc.call }))

import { sendToCard } from './board-link-send'
import { listBoardTerminals, type BoardTerminal } from './board-terminal-listing'
import { useDuduAdeStore } from './dudu-ade-store'
import { createRemoteTerminal } from './remote-board-actions'
import {
  REMOTE_CARD_LINGER_MS,
  REMOTE_USED_CARD_LINGER_MS,
  useRemoteCardStreams
} from './use-remote-card-view'
import { useBoardLayoutFiles } from './use-board-layout-files'
import { useBoardTerminals } from './use-board-terminals'
import { remoteBoardStatus } from './use-remote-board-status'

const STUDIO = { kind: 'environment', environmentId: 'studio' }

const summary = (tabId: string, extra: object = {}): object => ({
  handle: `term-${tabId}`,
  ptyId: `pty-${tabId}`,
  worktreeId: 'repo::/work',
  worktreePath: '/work',
  branch: 'main',
  tabId,
  leafId: 'leaf',
  title: tabId,
  connected: true,
  writable: true,
  lastOutputAt: 100,
  preview: '',
  ...extra
})

const card = (tabId: string, extra: Partial<BoardTerminal> = {}): BoardTerminal => ({
  key: `repo::/work::${tabId}::leaf`,
  handle: `term-${tabId}`,
  ptyId: null,
  title: tabId,
  paneTitle: null,
  worktreeId: 'repo::/work',
  worktreePath: '/work',
  branch: 'main',
  tabId,
  leafId: 'leaf',
  connected: true,
  lastOutputAt: 0,
  hostId: 'studio',
  ...extra
})

beforeEach(() => {
  rpc.call.mockReset()
})
afterEach(() => {
  vi.useRealTimers()
  useDuduAdeStore.getState().setBoardHost(null)
})

describe('a paired Mac on the board', () => {
  it('lists its terminals under the same card keys, with views routed to it', async () => {
    rpc.call.mockResolvedValue({ terminals: [summary('a', { agentIdentity: 'claude' })] })
    const [remote] = await listBoardTerminals('studio')
    expect(rpc.call.mock.calls[0][0]).toEqual(STUDIO)
    const [local] = await listBoardTerminals(null)
    expect(rpc.call.mock.calls[1][0]).toEqual({ kind: 'local' })
    expect(remote.key).toBe(local.key)
    expect(remote).toMatchObject({
      ptyId: 'remote:studio@@term-a',
      hostId: 'studio',
      agentIdentity: 'claude'
    })
    expect(local).toMatchObject({ ptyId: 'pty-a' })
    expect(local.hostId).toBeUndefined()
  })

  it('sends a command to the Mac that owns the card', async () => {
    rpc.call.mockResolvedValue({ send: { accepted: true } })
    await sendToCard(card('a'), '/compact')
    expect(rpc.call.mock.calls[0][0]).toEqual(STUDIO)
  })

  it('keeps each Mac its own boards', () => {
    const store = useDuduAdeStore.getState
    store().setCard('mine', { x: 1, y: 2, w: 3, h: 4 })
    store().setBoardHost('studio')
    expect(store().board.cards).toEqual({})
    store().setCard('theirs', { x: 5, y: 6, w: 7, h: 8 })
    // Switched back before the delayed write reached storage.
    store().setBoardHost(null)
    expect(Object.keys(store().board.cards)).toEqual(['mine'])
    store().setBoardHost('studio')
    expect(Object.keys(store().board.cards)).toEqual(['theirs'])
  })

  it('keeps the last cards and says so when the Mac stops answering', async () => {
    vi.useFakeTimers()
    rpc.call.mockResolvedValueOnce({ terminals: [summary('a')] })
    const { result } = renderHook(() => useBoardTerminals('studio'))
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(result.current).toMatchObject({ loaded: true, unreachable: false })
    rpc.call.mockRejectedValue(new Error('offline'))
    await act(() => vi.advanceTimersByTimeAsync(5_000))
    expect(result.current.unreachable).toBe(true)
    expect(result.current.terminals).toHaveLength(1)
    rpc.call.mockResolvedValue({ terminals: [summary('a', { lastOutputAt: 200 })] })
    await act(() => vi.advanceTimersByTimeAsync(5_000))
    expect(result.current.unreachable).toBe(false)
    expect(result.current.terminals[0].recentOutput).toBe(true)
  })

  it('does not call an unanswered first poll an empty board', async () => {
    rpc.call.mockRejectedValue(new Error('offline'))
    const { result } = renderHook(() => useBoardTerminals('studio'))
    await vi.waitFor(() => expect(result.current.unreachable).toBe(true))
    expect(result.current.loaded).toBe(false)
  })

  it('reads status from the host report, and from output for an agent without hooks', () => {
    const { meta, models } = remoteBoardStatus(
      [
        card('a', { agentIdentity: 'claude', paneTitle: 'QA' }),
        card('b', { agentIdentity: 'antigravity', recentOutput: true }),
        card('c', { recentOutput: true })
      ],
      [{ paneKey: 'a:leaf', state: 'waiting', agentType: 'claude' }]
    )
    expect(meta.get(card('a').key)).toMatchObject({ status: 'permission', tabName: 'QA' })
    expect(meta.get(card('b').key)?.status).toBe('working')
    expect(meta.get(card('c').key)?.status).toBeUndefined()
    expect(models['a:leaf']).toMatchObject({ agent: 'claude' })
    expect(models['c:leaf']).toBeUndefined()
  })

  it('opens a new terminal in the chosen card folder, else where work happened last', async () => {
    rpc.call.mockResolvedValue({ terminal: { tabId: 'new' } })
    const cards = [
      card('a', { worktreeId: 'one', lastOutputAt: 1 }),
      card('b', { worktreeId: 'two', lastOutputAt: 9 })
    ]
    await expect(createRemoteTerminal('studio', cards, cards[0].key)).resolves.toBe('new')
    await createRemoteTerminal('studio', cards, null)
    expect(rpc.call.mock.calls.map(([target, , params]) => [target, params.worktree])).toEqual([
      [STUDIO, 'id:one'],
      [STUDIO, 'id:two']
    ])
  })

  it('stops streaming a card left off screen, and one that was typed in much later', () => {
    vi.useFakeTimers()
    const view = renderHook(
      ({ visible, focused }) => useRemoteCardStreams(true, visible, focused),
      {
        initialProps: { visible: true, focused: false }
      }
    )
    view.rerender({ visible: false, focused: false })
    act(() => void vi.advanceTimersByTime(REMOTE_CARD_LINGER_MS - 1))
    expect(view.result.current).toBe(true)
    act(() => void vi.advanceTimersByTime(1))
    expect(view.result.current).toBe(false)
    view.rerender({ visible: true, focused: true })
    expect(view.result.current).toBe(true)
    view.rerender({ visible: false, focused: false })
    act(() => void vi.advanceTimersByTime(REMOTE_CARD_LINGER_MS * 2))
    expect(view.result.current).toBe(true)
    act(() => void vi.advanceTimersByTime(REMOTE_USED_CARD_LINGER_MS))
    expect(view.result.current).toBe(false)
  })

  it('never writes this Mac’s layout file from another Mac’s boards', () => {
    const write = vi.fn(async () => true)
    Object.assign(window, { api: { shell: { duduAdeWriteBoardLayout: write } } })
    const store = useDuduAdeStore.getState
    const mine = card('mine', { hostId: undefined })
    store().setCard(mine.key, { x: 0, y: 0, w: 1, h: 1 })
    const args = {
      identities: [{ key: mine.key, name: 'QA' }] as never,
      terminals: [mine],
      meta: new Map(),
      providerIds: {},
      savedLayout: null,
      layoutText: null,
      restored: true,
      rememberLayout: () => undefined
    }
    const view = renderHook(() => useBoardLayoutFiles(args))
    act(() => store().setCard(mine.key, { x: 9, y: 9, w: 1, h: 1 }))
    // The overlay unmounts this board only after the store already shows the other Mac's.
    act(() => store().setBoardHost('studio'))
    act(() => void store().addNote('text', { x: 0, y: 0 }))
    view.unmount()
    expect(write).not.toHaveBeenCalled()
  })

  it('follows a renamed or forgotten asset on the boards not on screen', () => {
    const store = useDuduAdeStore.getState
    store().addAssetCard('image:/a.png', { x: 0, y: 0 })
    store().setBoardHost('studio')
    store().forgetAsset('image:/a.png')
    store().setBoardHost(null)
    expect(Object.keys(store().board.cards)).not.toContain('asset:image:/a.png')
  })
})
