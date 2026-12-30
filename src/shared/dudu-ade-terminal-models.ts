import type { CollectedAssetKind } from './dudu-ade-asset-kinds'

/** Which agent CLI runs in a terminal pane. */
export type TerminalAgentKind = 'claude' | 'antigravity' | 'codex' | 'grok'

/** Model a terminal's agent session runs on; null fields are unknown. */
export type TerminalAgentModel = {
  model: string | null
  effort: string | null
  /** Running agent CLI when detected from process or runtime; absent on older Claude-only payloads. */
  agent?: TerminalAgentKind
  /** The conversation the process reports, and the one it was resumed from; either names the role in desk.json. */
  sessionId?: string
  resumeId?: string
  /** The name given on the command line (`claude -n <name>`); a title cannot overwrite it. */
  name?: string
  /** The folder the agent runs in, which can differ from the workspace its window was opened in. */
  cwd?: string
  /** What the agent said last and when, from its own session log; there even when its hooks do not reach the app. */
  reply?: { text: string; at: number }
}

/** One selectable model discovered from an agent CLI (e.g. `agy models`). */
export type AgentModelOption = {
  id: string
  label: string
  hint?: string
}

/** One terminal sent input to another (runtime handles), at host time in ms. */
export type TerminalHandoff = { from: string; to: string; at: number }

export type RecentMarkdown = { path: string; name: string; mtime: number }

export type BoardMarkdownRead =
  | { status: 'ok'; content: string; mtime: number }
  | { status: 'missing' | 'denied' }

export type BoardMarkdownWrite =
  | { status: 'ok'; mtime: number }
  | { status: 'conflict' | 'missing' | 'denied' }

/** Which agent an instruction file is for; 'common' is read by every agent, 'skill' is a Claude skill. */
export type AgentInstructionGroup = 'common' | 'claude' | 'codex' | 'antigravity' | 'grok' | 'skill'

export type AgentInstructionFile = {
  path: string
  group: AgentInstructionGroup
  label: string
  exists?: boolean
  mtime?: number
  description?: string
}

export type AgentToolStatus = {
  agent: 'claude' | 'codex' | 'antigravity' | 'grok'
  command: string
  installed: boolean
  path?: string
}

/** A file a conversation wrote, or an artifact link it produced; `at` is that line's time. Paths and links only, never message text. */
export type TranscriptAssetRef = { location: string; kind: CollectedAssetKind; at: number }

export type TranscriptAssetRequest = {
  /** Chat tabs: pane key (`tabId:chat`) and the provider conversation behind them. */
  chats: { paneKey: string; providerSessionId: string }[]
  /** References already handed over, per conversation; only newer ones come back. */
  seen: Record<string, number>
}

export type TranscriptAssets = {
  paneKey: string
  sessionId: string
  /** How many references this conversation has in total. */
  total: number
  refs: TranscriptAssetRef[]
}[]
