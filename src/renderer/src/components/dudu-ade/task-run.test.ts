// @vitest-environment happy-dom
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { TaskPlan } from '../../../../shared/dudu-ade-task-plan'
import type { BoardTerminal } from './board-terminal-listing'
import type * as BoardLinkSend from './board-link-send'
import { useDuduAdeStore } from './dudu-ade-store'
import { relayFor, runTask, taskPrompt } from './task-run'

const mocks = vi.hoisted(() => ({
  send: vi.fn(async () => true),
  launch: vi.fn((_args: { agent: string; prompt: string }): string | null => 'tab-1')
}))
vi.mock('./board-link-send', async (original) => ({
  ...(await original<typeof BoardLinkSend>()),
  sendToCard: mocks.send
}))
vi.mock('./launch-agent-window', () => ({ launchAgentWindow: mocks.launch }))

beforeAll(() => {
  Object.assign(window, { api: { shell: {} } })
})

const workspace = { id: 'w', path: '/repo', repo: 'repo', branch: 'dev', label: 'repo / dev' }
const plan: TaskPlan = {
  place: 'new',
  windowKey: null,
  reason: '',
  folderName: '소개 페이지',
  team: [
    { role: '제작', member: 'opus', task: '초안', why: '' },
    { role: '검토', member: 'codex', task: '확인', why: '' }
  ],
  handoff: null
}

describe('taskPrompt', () => {
  it('names what to read and where to save, and nothing when there is nothing', () => {
    expect(taskPrompt('할 일', null, [], null, null)).toBe('할 일')
    expect(taskPrompt('할 일', null, [{ name: 'a', path: '/a.md' }], '/h.md', '/out')).toBe(
      '할 일\n먼저 읽을 자료: 인계 문서 /h.md, /a.md\n결과물은 이 폴더에 저장해 주세요: /out'
    )
  })
})

describe('runTask', () => {
  it('opens only the conductor for a team and keeps the parts as nodes', async () => {
    const result = await runTask({
      task: '페이지',
      plan,
      files: [],
      terminal: undefined,
      workspace,
      neighbors: []
    })
    expect(result.ok).toBe(true)
    expect(mocks.launch).toHaveBeenCalledTimes(1)
    const { relay } = useDuduAdeStore.getState().board
    expect(relay?.nodes.map((n) => [n.role, n.pendingTab])).toEqual([
      ['지휘', 'tab-1'],
      ['제작', undefined],
      ['검토', undefined]
    ])
    expect(mocks.launch.mock.calls[0][0].prompt).toContain('목표: 페이지')
  })

  it('leaves a running relay alone and starts the next on its own board', async () => {
    const before = useDuduAdeStore.getState().board.id
    await runTask({ task: '둘째', plan, files: [], terminal: undefined, workspace, neighbors: [] })
    expect(useDuduAdeStore.getState().board.id).not.toBe(before)
  })

  it('reports a window that closed or did not take the text', async () => {
    const at: TaskPlan = { ...plan, place: 'window', windowKey: 'k' }
    const run = { task: 't', plan: at, files: [], workspace, neighbors: [] }
    expect((await runTask({ ...run, terminal: undefined })).ok).toBe(false)
    mocks.send.mockResolvedValueOnce(false)
    expect((await runTask({ ...run, terminal: { key: 'k' } as BoardTerminal })).ok).toBe(false)
  })
})

it('connects every part to the conductor', () => {
  const relay = relayFor(
    { task: 't', plan, files: [], terminal: undefined, workspace, neighbors: [] },
    workspace
  )
  expect(relay.edges).toHaveLength(2)
  expect(relay.told).toContain('제작')
})
