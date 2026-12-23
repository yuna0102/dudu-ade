import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { BoardTerminal } from './board-terminal-listing'

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(() => Promise.resolve()),
  setTabCustomTitle: vi.fn(),
  renameCard: vi.fn(),
  renameChat: vi.fn(() => Promise.resolve()),
  layouts: {} as Record<string, { root: { type: string } }>
}))
vi.mock('@/runtime/runtime-rpc-client', () => ({ callRuntimeRpc: mocks.rpc }))
vi.mock('@/runtime/structured-chat-rename', () => ({ renameStructuredChatTab: mocks.renameChat }))
vi.mock('@/store', () => ({
  useAppStore: {
    getState: () => ({
      setTabCustomTitle: mocks.setTabCustomTitle,
      terminalLayoutsByTabId: mocks.layouts,
      unifiedTabsByWorktree: { wt: [{ id: 'chat' }] }
    })
  }
}))
vi.mock('./dudu-ade-store', () => ({
  useDuduAdeStore: {
    getState: () => ({ renameCard: mocks.renameCard, board: { names: { k: '앱 기획' } } })
  }
}))
const { renameBoardWindow } = await import('./rename-board-window')

const terminal = (over: Partial<BoardTerminal> = {}): BoardTerminal =>
  ({
    key: 'k',
    handle: 'h',
    tabId: 't',
    worktreeId: 'wt',
    paneTitle: null,
    ...over
  }) as BoardTerminal

beforeEach(() => {
  vi.clearAllMocks()
  mocks.layouts = { t: { root: { type: 'leaf' } } }
})

describe('renaming a window from its card', () => {
  it('names the tab of a window that fills it', () => {
    renameBoardWindow(terminal(), '리서치')
    expect(mocks.renameCard).toHaveBeenCalledWith('k', '리서치')
    expect(mocks.setTabCustomTitle).toHaveBeenCalledWith('t', '리서치')
    expect(mocks.rpc).not.toHaveBeenCalled()
  })

  it('names only its own pane in a split tab', () => {
    mocks.layouts = { t: { root: { type: 'split' } } }
    renameBoardWindow(terminal(), '리서치')
    expect(mocks.setTabCustomTitle).not.toHaveBeenCalled()
    expect(mocks.rpc).toHaveBeenCalledWith({ kind: 'local' }, 'terminal.setPaneTitle', {
      terminal: 'h',
      title: '리서치'
    })
  })

  it('goes back to the role name when cleared', () => {
    renameBoardWindow(terminal({ paneTitle: '리서치' }), undefined)
    expect(mocks.setTabCustomTitle).toHaveBeenCalledWith('t', '앱 기획')
    expect(mocks.rpc).toHaveBeenCalledWith({ kind: 'local' }, 'terminal.setPaneTitle', {
      terminal: 'h',
      title: '앱 기획'
    })
  })

  it('renames a chat through its conversation', () => {
    renameBoardWindow(terminal({ chat: { sessionId: 's' }, tabId: 'chat' }), '상담')
    expect(mocks.renameChat).toHaveBeenCalledOnce()
    expect(mocks.setTabCustomTitle).not.toHaveBeenCalled()
  })
})
