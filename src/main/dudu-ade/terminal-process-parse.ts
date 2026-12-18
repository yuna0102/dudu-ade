import type { TerminalAgentKind } from '../../shared/dudu-ade-terminal-models'

export type ClaudeProcess = { pid: number; command: string }
export type AgentProcess = ClaudeProcess & { agent: TerminalAgentKind }

const AGY_SUBCOMMANDS = new Set([
  'models',
  'usage',
  'login',
  'logout',
  'update',
  'install',
  'help',
  'acp',
  'mcp',
  'plugin',
  'plugins',
  'changelog',
  'conversations',
  'agent',
  'agents',
  'remote-control',
  'mic-serve'
])

const AGY_NON_INTERACTIVE_FLAGS = new Set([
  '-p',
  '--print',
  '--prompt',
  '--version',
  '-h',
  '--help'
])

/** Flags that consume the next whitespace-separated token as their value (not a subcommand). */
const FLAGS_WITH_VALUE = new Set([
  '--model',
  '--effort',
  '--mode',
  '--agent',
  '--project',
  '--conversation',
  '--resume',
  '-r',
  '--add-dir',
  '--log-file',
  '--settings',
  '--output-format',
  '--input-format',
  '--json-schema',
  '--print-timeout',
  '-i',
  '--prompt-interactive',
  '-n',
  '--name'
])

/** Splits a `ps` command line (after the executable) into tokens, respecting single/double quotes when present. */
function tokenizeArgs(rest: string): string[] {
  const tokens: string[] = []
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g
  let match: RegExpExecArray | null
  while ((match = re.exec(rest)) !== null) {
    tokens.push(match[1] ?? match[2] ?? match[3])
  }
  return tokens
}

/** True when `agy` is invoked as a non-interactive subcommand or print/version call (not a prompt containing words like "login"). */
function isNonInteractiveAgy(rest: string): boolean {
  const tokens = tokenizeArgs(rest)
  let skipNext = false
  let seenFirstPositional = false
  for (const token of tokens) {
    if (skipNext) {
      skipNext = false
      continue
    }
    if (token === '--') {
      break
    }
    if (token.startsWith('-')) {
      const flag = token.includes('=') ? token.slice(0, token.indexOf('=')) : token
      if (AGY_NON_INTERACTIVE_FLAGS.has(flag)) {
        return true
      }
      if (!token.includes('=') && FLAGS_WITH_VALUE.has(flag)) {
        skipNext = true
      }
      continue
    }
    if (!seenFirstPositional) {
      seenFirstPositional = true
      if (AGY_SUBCOMMANDS.has(token)) {
        return true
      }
      // Once the first positional argument (a prompt) begins, trailing words are never subcommands.
      break
    }
  }
  return false
}

function agentKindOf(executable: string, rest: string): TerminalAgentKind | null {
  const base = executable.split('/').pop() ?? executable
  if (base === 'claude') {
    return 'claude'
  }
  if (base === 'agy') {
    return isNonInteractiveAgy(rest) ? null : 'antigravity'
  }
  if (base === 'codex') {
    return 'codex'
  }
  if (base === 'grok') {
    return 'grok'
  }
  return null
}

/** Interactive agent CLI processes (Claude, Antigravity `agy`, Codex, Grok) from `ps -o pid=,command=`. */
export function parseAgentProcesses(psOutput: string): AgentProcess[] {
  const found: AgentProcess[] = []
  for (const line of psOutput.split('\n')) {
    const match = /^\s*(\d+)\s+(\S+)(.*)$/.exec(line)
    if (!match) {
      continue
    }
    const executable = match[2]
    const agent = agentKindOf(executable, match[3])
    if (agent) {
      found.push({ pid: Number(match[1]), command: `${executable}${match[3]}`, agent })
    }
  }
  return found
}

/** `claude` CLI processes (native binary or a path ending in /claude) from `ps -o pid=,command=`. */
export function parseClaudeProcesses(psOutput: string): ClaudeProcess[] {
  return parseAgentProcesses(psOutput)
    .filter((entry) => entry.agent === 'claude')
    .map(({ pid, command }) => ({ pid, command }))
}

/** Reads one env var out of `ps eww` output (values containing spaces are cut at the first space). */
export function envValue(psEnvLine: string, name: string): string | null {
  return new RegExp(`(?:^|\\s)${name}=(\\S+)`).exec(psEnvLine)?.[1] ?? null
}

/** Reads a leading CLI option value before `--` or positional prompt arguments so prompt text cannot spoof flags. */
function leadingFlagValue(command: string, names: readonly string[]): string | null {
  const firstSpace = command.search(/\s/)
  if (firstSpace === -1) {
    return null
  }
  const tokens = tokenizeArgs(command.slice(firstSpace))
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i]
    if (token === '--') {
      break
    }
    if (!token.startsWith('-')) {
      // Stop once positional prompt arguments begin.
      break
    }
    const eq = token.indexOf('=')
    if (eq !== -1) {
      const flag = token.slice(0, eq)
      const val = token.slice(eq + 1)
      if (names.includes(flag)) {
        return val || null
      }
      continue
    }
    if (names.includes(token)) {
      const next = tokens[i + 1]
      return next && !next.startsWith('-') ? next : null
    }
    if (FLAGS_WITH_VALUE.has(token)) {
      i += 1
    }
  }
  return null
}

export function effortFromCommand(command: string): string | null {
  return leadingFlagValue(command, ['--effort'])
}

export function modelFlagFromCommand(command: string): string | null {
  return leadingFlagValue(command, ['--model'])
}

export function resumeIdFromCommand(command: string): string | undefined {
  return leadingFlagValue(command, ['--resume', '--conversation', '-r']) ?? undefined
}

/** `-n <name>` from the command line; ps drops the quotes, so the name runs to the next flag. */
export function nameFromCommand(command: string): string | null {
  return /\s(?:-n|--name)[\s=]+([^-\s][^]*?)(?=\s+--?[a-zA-Z]|$)/.exec(command)?.[1]?.trim() || null
}
