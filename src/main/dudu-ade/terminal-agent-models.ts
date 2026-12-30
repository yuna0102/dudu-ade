import { registerAntigravityModelsHandler, readAntigravityDefaultModel } from './antigravity-models'
import { registerGitBranchesHandler } from './git-branches'
import { registerAgentToolUsesHandler } from './agent-tools'
import { registerRelayFileHandlers } from './relay-files'
import { registerAgentInstructionHandlers } from './agent-instructions'
import { registerArtifactThumbHandlers } from './artifact-thumbs'
import { registerBoardAiHandler } from './board-ai'
import { registerSkillSummaryHandler } from './skill-summaries'
import { registerBrainTopicHandlers } from './brain-topics'
import { registerTaskAiHandlers } from './task-ai'
import { registerConnectionHandlers } from './connections'
import { registerMacSetupHandlers } from './mac-setup'
import { registerAgentActivityHandler } from './agent-activity'
import { registerCodeFileHandlers } from './code-files'
import { registerGitGraphHandler } from './git-graph'
import { execFile } from 'node:child_process'
import { open, readFile, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { ipcMain } from 'electron'
import { extractAssistantTextFromLine } from '../../shared/agent-hook-listener/transcript-entry-text'
import { AGENT_STATUS_ASSISTANT_MESSAGE_MAX_LENGTH } from '../../shared/agent-status-types'
import type { TerminalAgentModel } from '../../shared/dudu-ade-terminal-models'
import { resolveProcessCwd } from '../providers/process-cwd'
import { recentTerminalHandoffs, recordTerminalHandoff } from './terminal-handoffs'
import { registerBoardMarkdownHandlers } from './board-markdown'
import { registerBoardRestoreHandler } from './board-restore'
import { isPersonalCwd, registerTranscriptAssetHandlers } from './transcript-assets'
import { registerArtifactPageHandlers } from './artifact-page-protocol'
import { registerFormSavedWatch } from './form-saved-watch'
import {
  effortFromCommand,
  envValue,
  modelFlagFromCommand,
  nameFromCommand,
  parseAgentProcesses,
  parseClaudeProcesses,
  resumeIdFromCommand,
  type AgentProcess,
  type ClaudeProcess
} from './terminal-process-parse'

export {
  effortFromCommand,
  envValue,
  modelFlagFromCommand,
  nameFromCommand,
  parseAgentProcesses,
  parseClaudeProcesses,
  resumeIdFromCommand,
  type AgentProcess
}

const TAIL_BYTES = 256 * 1024
const PS_TIMEOUT_MS = 4_000

export type ClaudePane = ClaudeProcess & { paneKey: string; configDir: string }
export type AgentPane = AgentProcess & { paneKey: string; configDir: string }
type Reply = NonNullable<TerminalAgentModel['reply']>
type SessionLog = { model: string | null; reply: Reply | null }
type CachedLog = SessionLog & { mtimeMs: number; size: number }

// Session logs only change when a turn lands; unchanged files cost one stat.
const logByPath = new Map<string, CachedLog>()

function run(command: string, args: string[]): Promise<string> {
  return new Promise((resolve) => {
    execFile(
      command,
      args,
      { timeout: PS_TIMEOUT_MS, maxBuffer: 16 * 1024 * 1024 },
      (error, stdout) => resolve(error ? '' : stdout)
    )
  })
}

/** Claude Code names a project folder after its cwd with every non-alphanumeric character as '-'. */
export function claudeProjectDirName(cwd: string): string {
  return cwd.replace(/[^a-zA-Z0-9]/g, '-')
}

/** Newest assistant model in a session log tail. */
export function lastAssistantModel(tail: string): string | null {
  const lines = tail.split('\n')
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const line = lines[index]
    if (!line.includes('"type":"assistant"')) {
      continue
    }
    const model = /"model":"([^"]{1,80})"/.exec(line)?.[1]
    if (model && model !== '<synthetic>') {
      return model
    }
  }
  return null
}

/** The newest words the agent itself wrote in a session log tail; kept in memory only. */
export function lastAssistantReply(tail: string): Reply | null {
  const lines = tail.split('\n')
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const line = lines[index]
    if (!line.includes('"type":"assistant"') || line.includes('"isSidechain":true')) {
      continue
    }
    // Claude Code's own filler ("No response requested."), unlike an API error, is not an answer.
    if (line.includes('"model":"<synthetic>"') && !line.includes('"isApiErrorMessage":true')) {
      continue
    }
    const text = extractAssistantTextFromLine(line)
    if (text) {
      const at = Date.parse((JSON.parse(line) as { timestamp?: string }).timestamp ?? '')
      return { text: text.slice(0, AGENT_STATUS_ASSISTANT_MESSAGE_MAX_LENGTH), at: at || 0 }
    }
  }
  return null
}

async function readTail(path: string, size: number): Promise<string> {
  const handle = await open(path, 'r')
  try {
    const length = Math.min(size, TAIL_BYTES)
    const buffer = Buffer.alloc(length)
    await handle.read(buffer, 0, length, size - length)
    return buffer.toString('utf8')
  } finally {
    await handle.close()
  }
}

async function sessionIdOf(configDir: string, pid: number): Promise<string | null> {
  try {
    const session = JSON.parse(
      await readFile(join(configDir, 'sessions', `${pid}.json`), 'utf8')
    ) as { sessionId?: unknown }
    return typeof session.sessionId === 'string' ? session.sessionId : null
  } catch {
    return null
  }
}

async function readSessionLog(configDir: string, pid: number): Promise<SessionLog | null> {
  try {
    const session = JSON.parse(
      await readFile(join(configDir, 'sessions', `${pid}.json`), 'utf8')
    ) as {
      sessionId?: unknown
      cwd?: unknown
    }
    if (typeof session.sessionId !== 'string' || typeof session.cwd !== 'string') {
      return null
    }
    const logPath = join(
      configDir,
      'projects',
      claudeProjectDirName(session.cwd),
      `${session.sessionId}.jsonl`
    )
    const info = await stat(logPath)
    const cached = logByPath.get(logPath)
    if (cached && cached.mtimeMs === info.mtimeMs && cached.size === info.size) {
      return cached
    }
    const tail = await readTail(logPath, info.size)
    // The personal account's and personal folders' words are never read.
    const personal = configDir !== join(homedir(), '.claude') || isPersonalCwd(session.cwd)
    // A turn without an assistant line yet keeps the previous model and words.
    const log = {
      mtimeMs: info.mtimeMs,
      size: info.size,
      model: lastAssistantModel(tail) ?? cached?.model ?? null,
      reply: personal ? null : (lastAssistantReply(tail) ?? cached?.reply ?? null)
    }
    logByPath.set(logPath, log)
    return log
  } catch {
    return null
  }
}

/** Running agent CLI processes (Claude, Antigravity, Codex, Grok) that belong to an Orca pane. */
export async function readAgentPanes(): Promise<AgentPane[]> {
  if (process.platform === 'win32') {
    return []
  }
  const processes = parseAgentProcesses(await run('ps', ['-axww', '-o', 'pid=,command=']))
  if (processes.length === 0) {
    return []
  }
  const envOutput = await run('ps', [
    'eww',
    '-o',
    'pid=,command=',
    '-p',
    processes.map((entry) => entry.pid).join(',')
  ])
  const envByPid = new Map<number, string>()
  for (const line of envOutput.split('\n')) {
    const pid = Number(/^\s*(\d+)/.exec(line)?.[1])
    if (pid) {
      envByPid.set(pid, line)
    }
  }
  return processes.flatMap(({ pid, command, agent }) => {
    const env = envByPid.get(pid) ?? ''
    const paneKey = envValue(env, 'ORCA_PANE_KEY')
    return paneKey
      ? [
          {
            pid,
            command,
            agent,
            paneKey,
            configDir: envValue(env, 'CLAUDE_CONFIG_DIR') ?? join(homedir(), '.claude')
          }
        ]
      : []
  })
}

/** Running Claude Code processes that belong to an Orca pane, with their config folder. */
export async function readClaudePanes(): Promise<ClaudePane[]> {
  return (await readAgentPanes())
    .filter((entry) => entry.agent === 'claude')
    .map(({ pid, command, paneKey, configDir }) => ({ pid, command, paneKey, configDir }))
}

/** Model, agent kind and effort per Orca pane key (`tabId:leafId`) for every running agent process. */
export async function readTerminalAgentModels(): Promise<Record<string, TerminalAgentModel>> {
  const result: Record<string, TerminalAgentModel> = {}
  const panes = await readAgentPanes()
  const agyDefault = panes.some((p) => p.agent === 'antigravity')
    ? await readAntigravityDefaultModel()
    : null
  await Promise.all(
    panes.map(async ({ pid, command, agent, paneKey, configDir }) => {
      const cwd = await resolveProcessCwd(pid)
      if (agent === 'claude') {
        const log = await readSessionLog(configDir, pid)
        const model = log?.model ?? modelFlagFromCommand(command)
        const sessionId = await sessionIdOf(configDir, pid)
        const resumeId = resumeIdFromCommand(command)
        const name = nameFromCommand(command)
        result[paneKey] = {
          model,
          effort: effortFromCommand(command),
          agent,
          ...(sessionId ? { sessionId } : {}),
          ...(resumeId ? { resumeId } : {}),
          ...(name ? { name } : {}),
          ...(cwd ? { cwd } : {}),
          ...(log?.reply ? { reply: log.reply } : {})
        }
        return
      }
      const flagModel = modelFlagFromCommand(command)
      const fallbackModel =
        agent === 'antigravity'
          ? (agyDefault ?? 'Antigravity')
          : agent === 'codex'
            ? 'Codex'
            : 'Grok'
      const resumeId = resumeIdFromCommand(command)
      result[paneKey] = {
        model: flagModel ?? fallbackModel,
        effort: effortFromCommand(command),
        agent,
        ...(resumeId ? { resumeId } : {}),
        ...(cwd ? { cwd } : {})
      }
    })
  )
  return result
}

export function registerDuduAdeHandlers(getProjectRoots: () => string[] = () => []): void {
  registerBoardMarkdownHandlers(getProjectRoots)
  registerAgentInstructionHandlers(getProjectRoots)
  registerArtifactThumbHandlers()
  registerBoardAiHandler()
  registerSkillSummaryHandler()
  registerAgentActivityHandler(readClaudePanes)
  registerAgentToolUsesHandler(readClaudePanes)
  registerConnectionHandlers()
  registerMacSetupHandlers()
  registerTaskAiHandlers()
  registerBrainTopicHandlers()
  registerGitBranchesHandler()
  registerGitGraphHandler()
  registerCodeFileHandlers(getProjectRoots)
  registerRelayFileHandlers()
  registerBoardRestoreHandler()
  registerTranscriptAssetHandlers(readClaudePanes)
  registerArtifactPageHandlers()
  registerFormSavedWatch()
  registerAntigravityModelsHandler()
  ipcMain.handle('duduAde:terminalAgentModels', () => readTerminalAgentModels())
  ipcMain.handle('duduAde:terminalHandoffs', () => recentTerminalHandoffs())
  ipcMain.handle('duduAde:recordHandoff', (_event, from: unknown, to: unknown) => {
    if (typeof from === 'string' && typeof to === 'string') {
      recordTerminalHandoff(from, to)
    }
  })
}
