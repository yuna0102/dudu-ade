// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { applyWorktreeNavViewEntry } from '@/lib/worktree-nav-view-history-replay'
import { useAppStore } from '@/store'
import { setWorktreeNavViewActivator } from '@/store/slices/worktree-nav-history'
import { useDuduAdeStore } from './dudu-ade-store'
import { onlyPairedMac } from './use-only-paired-mac'
import { usePanelHistory } from './use-panel-history'

const dudu = (): ReturnType<typeof useDuduAdeStore.getState> => useDuduAdeStore.getState()
const app = (): ReturnType<typeof useAppStore.getState> => useAppStore.getState()

afterEach(cleanup)

beforeEach(() => {
  setWorktreeNavViewActivator(applyWorktreeNavViewEntry)
  useDuduAdeStore.setState({ panel: null, agentsTab: 'dashboard' })
  useAppStore.setState({
    activeView: 'terminal',
    activeWorktreeId: 'w1',
    worktreeNavHistory: ['w1'],
    worktreeNavHistoryIndex: 0
  })
  renderHook(() => usePanelHistory())
})

describe('usePanelHistory', () => {
  it('comes back to the board after settings and after the skills page', () => {
    act(() => dudu().openPanel('board'))
    act(() => app().openSettingsPage())
    expect(dudu().panel).toBeNull()
    act(() => app().closeSettingsPage())
    expect(dudu().panel).toBe('board')
    act(() => app().openSkillsPage())
    expect(dudu().panel).toBeNull()
    act(() => app().goBackWorktree())
    expect([dudu().panel, app().activeView]).toEqual(['board', 'terminal'])
  })

  it('closing Brain or the agents panel returns to the board, closing the board to the workspace', () => {
    act(() => dudu().openPanel('board'))
    act(() => dudu().openPanel('assets'))
    act(() => dudu().openAgents('skills'))
    act(() => dudu().closePanel())
    expect(dudu().panel).toBe('assets')
    act(() => dudu().closePanel())
    expect(dudu().panel).toBe('board')
    act(() => dudu().closePanel())
    expect(dudu().panel).toBeNull()
    act(() => app().openSettingsPage())
    act(() => app().closeSettingsPage())
    expect(dudu().panel).toBeNull()
  })

  it('back and forward step through the panels and hand the screen to a workspace', () => {
    act(() => dudu().openPanel('board'))
    act(() => dudu().openPanel('assets'))
    act(() => app().goBackWorktree())
    expect(dudu().panel).toBe('board')
    act(() => app().goForwardWorktree())
    expect(dudu().panel).toBe('assets')
    act(() => useAppStore.setState({ activeWorktreeId: 'w2' }))
    expect(dudu().panel).toBeNull()
  })
})

describe('onlyPairedMac', () => {
  it('opens the one paired Mac until the user picked one, and never guesses between two', () => {
    expect(onlyPairedMac(['a'], null)).toBe('a')
    expect(onlyPairedMac(['a'], 'null')).toBeNull()
    expect(onlyPairedMac(['a', 'b'], null)).toBeNull()
    expect(onlyPairedMac([], null)).toBeNull()
  })
})
