import { existsSync } from 'node:fs'
import { hostname } from 'node:os'
import { ipcMain, shell } from 'electron'
import type { AiAccount, MacSetupStatus } from '../../shared/dudu-ade-connections'
import { toolStatus } from './agent-instructions'
import { runTool } from './run-tool'

const TAILSCALE = [
  '/Applications/Tailscale.app/Contents/MacOS/Tailscale',
  '/opt/homebrew/bin/tailscale',
  '/usr/local/bin/tailscale'
]
const GH = ['/opt/homebrew/bin/gh', '/usr/local/bin/gh']

/** Tailscale's own answer, kept to what the setup shows: is it on, and which other Macs are there. */
export function tailscaleFrom(json: string): Pick<MacSetupStatus, 'tailscale' | 'macs'> {
  try {
    const status = JSON.parse(json) as {
      BackendState?: string
      Peer?: Record<string, { HostName?: string; OS?: string; Online?: boolean }> | null
    }
    return {
      tailscale: status.BackendState === 'Running' ? 'on' : 'off',
      macs: Object.values(status.Peer ?? {})
        .filter((peer) => peer.OS === 'macOS' && peer.HostName)
        .map((peer) => ({ name: peer.HostName!, online: peer.Online === true }))
    }
  } catch {
    return { tailscale: 'off', macs: [] }
  }
}

/** `pmset -g custom`: the sleep minutes while on power; 0 is never. */
export function staysAwakeFrom(custom: string): boolean {
  const onPower = custom.split(/^AC Power:/m)[1] ?? custom
  return /^\s*sleep\s+0\b/m.test(onPower)
}

export function claudeAccountFrom(json: string): Pick<AiAccount, 'signedIn' | 'who'> {
  try {
    const status = JSON.parse(json) as { loggedIn?: unknown; email?: unknown }
    return {
      signedIn: status.loggedIn === true,
      who: typeof status.email === 'string' ? status.email : null
    }
  } catch {
    return { signedIn: false, who: null }
  }
}

async function readMacSetup(): Promise<MacSetupStatus> {
  const tailscale = TAILSCALE.find((path) => existsSync(path))
  const [name, battery, custom, network] = await Promise.all([
    runTool('/usr/sbin/scutil', ['--get', 'ComputerName']),
    runTool('/usr/bin/pmset', ['-g', 'batt']),
    runTool('/usr/bin/pmset', ['-g', 'custom']),
    tailscale ? runTool(tailscale, ['status', '--json']) : null
  ])
  return {
    name: name.out.trim() || hostname(),
    laptop: battery.out.includes('InternalBattery'),
    staysAwake: staysAwakeFrom(custom.out),
    ...(network ? tailscaleFrom(network.out) : { tailscale: 'missing' as const, macs: [] })
  }
}

async function readAiAccounts(): Promise<AiAccount[]> {
  const tools = toolStatus()
  const pathOf = (agent: string): string | undefined =>
    tools.find((tool) => tool.agent === agent)?.path
  const none = { installed: false, signedIn: false, who: null }
  const claude = pathOf('claude')
  const agy = pathOf('antigravity')
  const codex = pathOf('codex')
  const gh = [...GH, `${process.env.HOME}/.local/bin/gh`].find((path) => existsSync(path))
  return Promise.all([
    claude
      ? runTool(claude, ['auth', 'status', '--json']).then(({ out }) => ({
          id: 'claude' as const,
          installed: true,
          ...claudeAccountFrom(out)
        }))
      : { id: 'claude' as const, ...none },
    agy
      ? runTool(agy, ['models'], { timeoutMs: 20_000 }).then(({ out }) => ({
          id: 'antigravity' as const,
          installed: true,
          // Lists its models only for a signed-in account.
          signedIn: /^\S+\t\S/m.test(out),
          who: null
        }))
      : { id: 'antigravity' as const, ...none },
    codex
      ? runTool(codex, ['login', 'status']).then(({ ok }) => ({
          id: 'codex' as const,
          installed: true,
          signedIn: ok,
          who: null
        }))
      : { id: 'codex' as const, ...none },
    gh
      ? runTool(gh, ['api', 'user', '--jq', '.login']).then(({ ok, out }) => ({
          id: 'github' as const,
          installed: true,
          signedIn: ok,
          who: ok ? out.trim() || null : null
        }))
      : { id: 'github' as const, ...none }
  ])
}

export function registerMacSetupHandlers(): void {
  ipcMain.handle('duduAde:macSetup', () => readMacSetup())
  ipcMain.handle('duduAde:openSleepSettings', (_event, laptop: unknown) =>
    shell.openExternal(
      `x-apple.systempreferences:com.apple.${laptop === true ? 'Battery' : 'Energy-Saver'}-Settings.extension`
    )
  )
  ipcMain.handle('duduAde:aiAccounts', () => readAiAccounts())
}
