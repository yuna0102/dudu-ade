import { stat } from 'node:fs/promises'
import { ipcMain } from 'electron'
import type { AgentToolUse } from '../../shared/dudu-ade-code-board'
import { ACTIVITY_WINDOW_MS, subagentLogs, tail } from './agent-activity'
import type { ClaudePane } from './terminal-agent-models'
import { terminalLog } from './transcript-assets'

const GH_COMMAND = /(^|[\s;&|(])(gh\s+(pr|run|workflow|issue|api|repo)\b|git\s+push\b)/

/** Which outside tool a tool call belongs to, with a short note of what it did; null for everything else. */
export function classifyToolUse(
  name: string,
  input: unknown
): Omit<AgentToolUse, 'paneKey' | 'at'> | null {
  const action = name.split('__').at(-1) ?? name
  if (name === 'Skill') {
    const skill = (input as { skill?: unknown } | null)?.skill
    return typeof skill === 'string' && skill ? { tool: 'skill', detail: skill.slice(0, 60) } : null
  }
  if (name === 'Bash') {
    const command = (input as { command?: unknown } | null)?.command
    if (typeof command === 'string' && GH_COMMAND.test(command)) {
      return { tool: 'github', detail: command.trim().split('\n')[0].slice(0, 80) }
    }
    return null
  }
  const lower = name.toLowerCase()
  if (lower.includes('figma')) {
    return { tool: 'figma', detail: action }
  }
  if (lower.includes('chrome') || lower.includes('browser')) {
    return { tool: 'chrome', detail: action }
  }
  if (lower.includes('linear')) {
    return { tool: 'linear', detail: action }
  }
  if (lower.includes('github')) {
    return { tool: 'github', detail: action }
  }
  return null
}

/** Outside-tool calls in log lines since a time, newest last. */
export function toolUsesInLines(paneKey: string, text: string, since: number): AgentToolUse[] {
  const uses: AgentToolUse[] = []
  for (const line of text.split('\n')) {
    if (!line.includes('"tool_use"')) {
      continue
    }
    let entry: { timestamp?: unknown; message?: { content?: unknown } }
    try {
      entry = JSON.parse(line)
    } catch {
      continue
    }
    const at = typeof entry.timestamp === 'string' ? Date.parse(entry.timestamp) : Number.NaN
    if (!(at >= since)) {
      continue
    }
    const blocks = Array.isArray(entry.message?.content) ? entry.message.content : []
    for (const block of blocks as { type?: unknown; name?: unknown; input?: unknown }[]) {
      const found =
        block?.type === 'tool_use' ? classifyToolUse(String(block.name), block.input) : null
      if (found) {
        uses.push({ paneKey, at, ...found })
      }
    }
  }
  return uses
}

/** The latest few outside-tool calls of every open Claude window and its sub-agents in the last half hour. */
export async function readAgentTools(
  readPanes: () => Promise<ClaudePane[]>,
  now = Date.now()
): Promise<AgentToolUse[]> {
  const since = now - ACTIVITY_WINDOW_MS
  const result: AgentToolUse[] = []
  for (const pane of await readPanes()) {
    const log = await terminalLog(pane)
    if (!log) {
      continue
    }
    const paths = [log.logPath, ...(await subagentLogs(log.logPath, since)).map((sub) => sub.path)]
    const uses: AgentToolUse[] = []
    for (const path of paths) {
      const info = await stat(path).catch(() => null)
      if (info && info.mtimeMs >= since) {
        uses.push(...toolUsesInLines(pane.paneKey, await tail(path).catch(() => ''), since))
      }
    }
    result.push(...uses.sort((a, b) => b.at - a.at).slice(0, 12))
  }
  return result
}

export function registerAgentToolUsesHandler(readPanes: () => Promise<ClaudePane[]>): void {
  let running: Promise<AgentToolUse[]> | null = null
  ipcMain.handle('duduAde:agentToolUses', () => {
    running ??= readAgentTools(readPanes).finally(() => {
      running = null
    })
    return running
  })
}
