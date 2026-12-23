import { create } from 'zustand'
import type { AiVaultSession } from '../../../../shared/ai-vault-types'
import type { TerminalAgentModel } from '../../../../shared/dudu-ade-terminal-models'
import { readPersistedJson, writePersistedJsonSoon } from './dudu-ade-persistence'

const KEY = 'dudu-ade:session-windows'
const MAX = 3_000

type Ledger = Record<string, string>

const isLedger = (raw: unknown): boolean =>
  !!raw && typeof raw === 'object' && Object.values(raw).every((name) => typeof name === 'string')

/** Which window a conversation ran in, kept after the window closed. */
export const useSessionLedger = create<{ windowOf: Ledger }>(() => ({
  windowOf: readPersistedJson<Ledger>(KEY, {}, isLedger)
}))

/** Notes the conversation each open window is in. */
export function noteSessions(
  terminals: readonly { paneKey: string; name: string }[],
  models: Readonly<Record<string, TerminalAgentModel>>
): void {
  const { windowOf } = useSessionLedger.getState()
  const next = { ...windowOf }
  let changed = false
  for (const { paneKey, name } of terminals) {
    const info = models[paneKey]
    for (const id of [info?.sessionId, info?.resumeId]) {
      if (id && name && next[id] !== name) {
        next[id] = name
        changed = true
      }
    }
  }
  if (changed) {
    const kept = Object.fromEntries(Object.entries(next).slice(-MAX))
    useSessionLedger.setState({ windowOf: kept })
    writePersistedJsonSoon(KEY, kept)
  }
}

/** Personal conversations stay out of the work board, and one-off runs in scratch folders are not work to go back to. */
const isHidden = (session: AiVaultSession): boolean =>
  /^(\/private)?\/(tmp|var\/folders)(\/|$)/.test(session.cwd ?? '') ||
  /\/personal-agent(\/|$)/.test(session.cwd ?? '') ||
  session.filePath.includes('/.claude-yuna/')

export type SessionGroup = { name: string; at: number; sessions: AiVaultSession[] }

const timeOf = (session: AiVaultSession): number =>
  Date.parse(session.updatedAt ?? session.modifiedAt) || 0

/** Conversations under the window they ran in, or the folder when the window is not known; latest first. */
export function groupSessions(
  sessions: readonly AiVaultSession[],
  windowOf: Ledger,
  search: string
): SessionGroup[] {
  const words = search.trim().toLowerCase()
  const groups = new Map<string, SessionGroup>()
  for (const session of sessions) {
    const name = windowOf[session.sessionId] ?? session.cwd?.split('/').findLast(Boolean) ?? '기타'
    if (
      session.subagent ||
      isHidden(session) ||
      session.messageCount === 0 ||
      (words && !`${name} ${session.title}`.toLowerCase().includes(words))
    ) {
      continue
    }
    const group = groups.get(name) ?? { name, at: 0, sessions: [] }
    group.sessions.push(session)
    group.at = Math.max(group.at, timeOf(session))
    groups.set(name, group)
  }
  return [...groups.values()]
    .map((group) => ({
      ...group,
      sessions: group.sessions.toSorted((a, b) => timeOf(b) - timeOf(a))
    }))
    .toSorted((a, b) => b.at - a.at)
}

export const sessionTime = timeOf
