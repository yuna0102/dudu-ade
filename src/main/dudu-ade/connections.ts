import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { ipcMain } from 'electron'
import type {
  ConnectionAgent,
  ConnectionState,
  ConnectionsStatus,
  FolderConnection,
  ServiceConnection
} from '../../shared/dudu-ade-connections'
import { toolStatus } from './agent-instructions'
import { runTool } from './run-tool'
import { isExcludedPath } from './user-paths'

const LIST_TIMEOUT_MS = 60_000

/** Always listed, connected or not. `url` is set only where any agent may sign in to it by itself. */
const SERVICES: { id: string; name: string; match: RegExp; url?: string }[] = [
  { id: 'slack', name: 'Slack', match: /slack/i },
  { id: 'linear', name: 'Linear', match: /linear/i, url: 'https://mcp.linear.app/mcp' },
  { id: 'drive', name: 'Google Drive', match: /google[ _-]?drive|drivemcp/i },
  { id: 'gmail', name: 'Gmail', match: /gmail/i },
  { id: 'calendar', name: 'Google Calendar', match: /google[ _-]?calendar|calendarmcp/i },
  { id: 'figma', name: 'Figma', match: /figma/i },
  { id: 'notion', name: 'Notion', match: /notion/i, url: 'https://mcp.notion.com/mcp' }
]

export type ListedServer = { server: string; address: string; state: ConnectionState }

/** `claude mcp list`: `name: address (HTTP) - ✔ Connected`. */
export function claudeServersFrom(out: string): ListedServer[] {
  return out.split('\n').flatMap((line) => {
    const found = /^(\S.*?): (.+) - (.+)$/.exec(line.trim())
    if (!found) {
      return []
    }
    const [, server, address, status] = found
    return [
      {
        server,
        address,
        state: /needs authentication/i.test(status)
          ? 'login'
          : /✔|✓|\bconnected\b/i.test(status) && !/not connected/i.test(status)
            ? 'on'
            : 'failed'
      }
    ]
  })
}

/** `agy mcp list`: a table of NAME, TYPE, STATUS, COMMAND/URL. It does not tell whether the service answers. */
export function agyServersFrom(out: string): ListedServer[] {
  return out.split('\n').flatMap((line) => {
    const found = /^(\S+)\s+(?:http|sse|stdio)\s+(enabled|disabled)\s+(.+)$/.exec(line.trim())
    return found
      ? [{ server: found[1], address: found[3], state: found[2] === 'enabled' ? 'on' : 'failed' }]
      : []
  })
}

const RANK: ConnectionState[] = ['on', 'login', 'failed', 'none']

/** One row per service. Known ones come first and stay listed when missing; the rest keep the server's name. */
export function serviceRows(
  lists: Partial<Record<ConnectionAgent, ListedServer[]>>
): ServiceConnection[] {
  const rows = new Map<string, ServiceConnection>(
    SERVICES.map(({ id, name }) => [id, { id, name, agents: {} }])
  )
  for (const [agent, servers] of Object.entries(lists) as [ConnectionAgent, ListedServer[]][]) {
    for (const { server, address, state } of servers) {
      const known = SERVICES.find(({ match }) => match.test(server) || match.test(address))
      const bare = server.replace(/^claude\.ai /, '').replace(/^plugin:(?:.*:)?/, '')
      const name = `${bare.charAt(0).toUpperCase()}${bare.slice(1)}`
      const id = known?.id ?? name.toLowerCase()
      const row = rows.get(id) ?? { id, name, agents: {} }
      rows.set(id, row)
      const before = row.agents[agent]
      // The same service set up twice counts as its better one.
      if (!before || RANK.indexOf(state) < RANK.indexOf(before.state)) {
        row.agents[agent] = { state, server }
      }
    }
  }
  return [...rows.values()]
}

type ClaudeConfig = {
  mcpServers?: Record<string, unknown>
  projects?: Record<string, { mcpServers?: Record<string, unknown> }>
}

export function folderOnlyFrom(
  config: ClaudeConfig,
  hidden: (folder: string) => boolean
): FolderConnection[] {
  return Object.entries(config.projects ?? {}).flatMap(([folder, project]) =>
    hidden(folder)
      ? []
      : Object.keys(project.mcpServers ?? {})
          .filter((server) => !(server in (config.mcpServers ?? {})))
          .map((server) => ({ server, folder }))
  )
}

const readConfig = async (): Promise<ClaudeConfig> => {
  try {
    return JSON.parse(await readFile(join(homedir(), '.claude.json'), 'utf8')) as ClaudeConfig
  } catch {
    return {}
  }
}

const pathOf = (agent: ConnectionAgent): string | undefined =>
  toolStatus().find((tool) => tool.agent === agent)?.path

async function readConnections(): Promise<ConnectionsStatus> {
  const [claude, agy] = [pathOf('claude'), pathOf('antigravity')]
  const [fromClaude, fromAgy, config] = await Promise.all([
    claude ? runTool(claude, ['mcp', 'list'], { timeoutMs: LIST_TIMEOUT_MS }) : null,
    agy ? runTool(agy, ['mcp', 'list'], { timeoutMs: LIST_TIMEOUT_MS }) : null,
    readConfig()
  ])
  return {
    services: serviceRows({
      ...(fromClaude?.ok ? { claude: claudeServersFrom(fromClaude.out) } : {}),
      ...(fromAgy?.ok ? { antigravity: agyServersFrom(fromAgy.out) } : {})
    }),
    folderOnly: folderOnlyFrom(config, isExcludedPath),
    unread: [
      ...(fromClaude?.ok ? [] : (['claude'] as const)),
      ...(fromAgy?.ok ? [] : (['antigravity'] as const))
    ]
  }
}

/** Adds a service from the fixed list to Antigravity. The renderer names the service, never an address. */
async function addToAntigravity(id: unknown): Promise<boolean> {
  const service = SERVICES.find((entry) => entry.id === id)
  const agy = pathOf('antigravity')
  if (!service?.url || !agy) {
    return false
  }
  return (await runTool(agy, ['mcp', 'add', service.id, service.url])).ok
}

/** Copies a one-folder connection to the user's own settings, so every folder has it. The folder keeps its own. */
async function widen(args: { server?: unknown; folder?: unknown } | null): Promise<boolean> {
  const { server, folder } = args ?? {}
  const claude = pathOf('claude')
  if (typeof server !== 'string' || typeof folder !== 'string' || !claude) {
    return false
  }
  const config = await readConfig()
  const listed = folderOnlyFrom(config, isExcludedPath).some(
    (entry) => entry.server === server && entry.folder === folder
  )
  if (!listed || server.startsWith('-')) {
    return false
  }
  // Through stdin: it may hold a key, and arguments are visible to every process.
  return (
    await runTool(claude, ['mcp', 'add-json', '--scope', 'user', server, '-'], {
      input: JSON.stringify(config.projects![folder].mcpServers![server])
    })
  ).ok
}

export function registerConnectionHandlers(): void {
  ipcMain.handle('duduAde:connections', () => readConnections())
  ipcMain.handle('duduAde:connectAntigravity', (_event, id: unknown) => addToAntigravity(id))
  ipcMain.handle(
    'duduAde:widenConnection',
    (_event, args: { server?: unknown; folder?: unknown } | null) => widen(args)
  )
}
