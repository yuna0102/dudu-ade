import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ ipcMain: { handle: vi.fn() }, shell: {} }))

const { agyServersFrom, claudeServersFrom, folderOnlyFrom, serviceRows } =
  await import('./connections')
const { claudeAccountFrom, staysAwakeFrom, tailscaleFrom } = await import('./mac-setup')

describe('connections', () => {
  const claude = claudeServersFrom(
    [
      'Checking MCP server health…',
      '',
      'claude.ai Google Drive: https://drivemcp.googleapis.com/mcp - ✔ Connected',
      'plugin:figma:figma: https://mcp.figma.com/mcp (HTTP) - ✔ Connected',
      'plugin:vercel:vercel: https://mcp.vercel.com (HTTP) - ! Needs authentication',
      'db: npx -y some - thing - ✘ Failed to connect'
    ].join('\n')
  )

  it('reads what Claude lists', () => {
    expect(claude.map(({ server, state }) => [server, state])).toEqual([
      ['claude.ai Google Drive', 'on'],
      ['plugin:figma:figma', 'on'],
      ['plugin:vercel:vercel', 'login'],
      ['db', 'failed']
    ])
  })

  it('keeps asked-for services listed when missing and puts both agents on one row', () => {
    const agy = agyServersFrom(
      'NAME    TYPE   STATUS    COMMAND/URL\nlinear  http   enabled   https://mcp.linear.app/mcp\nx  stdio  disabled  node x.js'
    )
    const rows = serviceRows({ claude, antigravity: agy })
    const row = (id: string) => rows.find((entry) => entry.id === id)
    expect(row('slack')?.agents).toEqual({})
    expect(row('drive')?.agents.claude?.state).toBe('on')
    expect(row('linear')?.agents).toEqual({ antigravity: { state: 'on', server: 'linear' } })
    expect(row('vercel')?.name).toBe('Vercel')
    expect(row('x')?.agents.antigravity?.state).toBe('failed')
  })

  it('finds connections only one folder has, without their settings', () => {
    const found = folderOnlyFrom(
      {
        mcpServers: { a: {} },
        projects: {
          '/w': { mcpServers: { a: {}, b: { env: { KEY: 'secret' } } } },
          '/private': { mcpServers: { c: {} } }
        }
      },
      (folder) => folder === '/private'
    )
    expect(found).toEqual([{ server: 'b', folder: '/w' }])
  })
})

describe('mac setup', () => {
  it('reads Tailscale, sleep and the Claude account', () => {
    expect(
      tailscaleFrom(
        JSON.stringify({
          BackendState: 'Running',
          Peer: {
            a: { HostName: 'Book', OS: 'macOS', Online: true },
            b: { HostName: 'Phone', OS: 'iOS', Online: true }
          }
        })
      )
    ).toEqual({ tailscale: 'on', macs: [{ name: 'Book', online: true }] })
    expect(tailscaleFrom('Tailscale is stopped.').tailscale).toBe('off')
    expect(staysAwakeFrom('Battery Power:\n sleep 1\nAC Power:\n displaysleep 10\n sleep 0')).toBe(
      true
    )
    expect(staysAwakeFrom('Battery Power:\n sleep 0\nAC Power:\n sleep 10')).toBe(false)
    expect(claudeAccountFrom('{"loggedIn":true,"email":"a@b.c"}')).toEqual({
      signedIn: true,
      who: 'a@b.c'
    })
    expect(claudeAccountFrom('nope').signedIn).toBe(false)
  })
})
