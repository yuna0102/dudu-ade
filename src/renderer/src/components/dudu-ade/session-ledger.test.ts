import { describe, expect, it } from 'vitest'
import type { AiVaultSession } from '../../../../shared/ai-vault-types'
import { groupSessions, noteSessions, useSessionLedger } from './session-ledger'

const session = (id: string, patch: Partial<AiVaultSession> = {}): AiVaultSession =>
  ({
    id,
    sessionId: id,
    title: `${id} 대화`,
    cwd: '/Users/me/projects/app',
    filePath: `/Users/me/.claude/projects/x/${id}.jsonl`,
    updatedAt: '2026-12-20T00:00:00Z',
    modifiedAt: '2026-12-20T00:00:00Z',
    messageCount: 3,
    subagent: null,
    ...patch
  }) as AiVaultSession

describe('groupSessions', () => {
  it('puts conversations under their window, else their folder, latest group first', () => {
    const groups = groupSessions(
      [
        session('a'),
        session('b', { updatedAt: '2026-12-22T00:00:00Z' }),
        session('c', { updatedAt: '2026-12-21T00:00:00Z' })
      ],
      { b: '앱 기획', c: '앱 기획' },
      ''
    )
    expect(groups.map((g) => [g.name, g.sessions.map((s) => s.sessionId)])).toEqual([
      ['앱 기획', ['b', 'c']],
      ['app', ['a']]
    ])
  })

  it('leaves out personal, scratch, empty and sub-agent conversations', () => {
    const groups = groupSessions(
      [
        session('a', { cwd: '/Users/me/projects/personal-agent' }),
        session('b', { filePath: '/Users/me/.claude-yuna/projects/x/b.jsonl' }),
        session('c', { messageCount: 0 }),
        session('d', { cwd: '/private/tmp/x' })
      ],
      {},
      ''
    )
    expect(groups).toEqual([])
  })

  it('finds by window name or title', () => {
    expect(groupSessions([session('a'), session('b')], { a: 'QA' }, 'qa')).toHaveLength(1)
  })
})

it('remembers the window a conversation ran in', () => {
  noteSessions([{ paneKey: 't:1', name: '디자인' }], {
    't:1': { model: null, effort: null, sessionId: 's1', resumeId: 's0' }
  })
  expect(useSessionLedger.getState().windowOf).toMatchObject({ s1: '디자인', s0: '디자인' })
})
