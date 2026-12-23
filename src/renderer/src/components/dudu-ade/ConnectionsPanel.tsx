import { useCallback, useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type {
  ConnectionAgent,
  ConnectionState,
  ConnectionsStatus,
  ServiceConnection
} from '../../../../shared/dudu-ade-connections'
import { OnboardingInlineCommandTerminal } from '../onboarding/OnboardingInlineCommandTerminal'
import { openAccountSettings } from './AgentsDashboard'
import { AiAccounts, useAiAccounts } from './AiAccounts'

const CLAUDE_CONNECTORS = 'https://claude.ai/settings/connectors'
/** Services Antigravity can sign in to by itself. */
const ANTIGRAVITY_CAN = new Set(['linear', 'notion'])
const STATE: Record<ConnectionState, { label: string; dot: string }> = {
  on: { label: '연결됨', dot: 'bg-status-success' },
  login: { label: '로그인 필요', dot: 'bg-amber-400' },
  failed: { label: '응답 없음', dot: 'bg-destructive' },
  none: { label: '연결 안 됨', dot: 'bg-muted-foreground/40' }
}

const shellQuote = (value: string): string => `'${value.replace(/'/g, `'\\''`)}'`

type SignIn = { command: string; name: string }

function StateCell({
  service,
  agent,
  unread,
  onSignIn,
  onChanged
}: {
  service: ServiceConnection
  agent: ConnectionAgent
  unread: boolean
  onSignIn: (signIn: SignIn) => void
  onChanged: () => void
}): React.JSX.Element {
  const { state, server } = service.agents[agent] ?? { state: 'none' as const, server: null }
  const connect =
    agent === 'claude'
      ? state === 'login' && server
        ? () => onSignIn({ command: `claude mcp login ${shellQuote(server)}`, name: service.name })
        : () => void window.api.shell.openUrl(CLAUDE_CONNECTORS)
      : ANTIGRAVITY_CAN.has(service.id)
        ? () =>
            void window.api.shell.duduAdeConnectAntigravity?.(service.id).then((ok) => {
              if (ok) {
                toast.success(
                  `Gemini에 ${service.name}을(를) 추가했습니다. Gemini 창에서 처음 쓸 때 로그인 창이 뜹니다`
                )
                onChanged()
              } else {
                toast.error('추가하지 못했습니다. Gemini 로그인을 먼저 확인해 주세요')
              }
            })
        : null
  if (unread) {
    return <span className="text-xs text-muted-foreground">확인하지 못했습니다</span>
  }
  return (
    <span className="flex items-center gap-2 text-xs">
      <span className={cn('size-2 shrink-0 rounded-full', STATE[state].dot)} />
      <span className={cn(state === 'none' && 'text-muted-foreground')}>
        {state === 'none' && !connect ? 'Claude 창에서 사용' : STATE[state].label}
      </span>
      {state !== 'on' && connect ? (
        <Button size="xs" variant="outline" onClick={connect}>
          {state === 'login' ? '로그인' : '연결'}
        </Button>
      ) : null}
    </span>
  )
}

/** AI accounts and outside services in one place, as every window on this Mac sees them. */
export function ConnectionsPanel(): React.JSX.Element {
  const accounts = useAiAccounts()
  const [status, setStatus] = useState<ConnectionsStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [signIn, setSignIn] = useState<SignIn | null>(null)
  const refresh = useCallback(() => {
    setBusy(true)
    void Promise.resolve(window.api.shell.duduAdeConnections?.())
      .then((found) => found && setStatus(found))
      .catch(() => toast.error('연결 상태를 읽지 못했습니다. 잠시 뒤 다시 확인해 주세요'))
      .finally(() => setBusy(false))
  }, [])
  useEffect(() => {
    refresh()
    // Back from signing in with the browser: the list should already be right.
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [refresh])
  const widen = async (server: string, folder: string): Promise<void> => {
    const ok = await window.api.shell
      .duduAdeWidenConnection?.({ server, folder })
      .catch(() => false)
    if (ok) {
      toast.success(`${server}을(를) 모든 폴더에서 쓸 수 있습니다`)
      refresh()
    } else {
      toast.error('바꾸지 못했습니다. 같은 이름의 연결이 이미 있는지 확인해 주세요')
    }
  }
  return (
    <div className="h-full overflow-auto scrollbar-sleek p-6">
      <div className="mx-auto flex max-w-4xl flex-col gap-8">
        <section aria-label="AI 계정">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">AI 계정</h2>
            <Button size="xs" variant="ghost" onClick={openAccountSettings}>
              계정 여러 개 관리
            </Button>
          </div>
          <AiAccounts {...accounts} />
        </section>
        <section aria-label="외부 서비스">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">외부 서비스</h2>
            <Button size="xs" variant="ghost" disabled={busy} onClick={refresh}>
              <RefreshCw className={cn(busy && 'animate-spin')} />
              {busy ? '확인하는 중' : '다시 확인'}
            </Button>
          </div>
          <p className="mb-3 text-sm break-keep text-muted-foreground">
            Claude 연결은 계정에 붙으므로, 한 번 연결하면 모든 Claude 터미널에서 똑같이 쓸 수
            있습니다
          </p>
          {status ? (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="py-2 font-medium">서비스</th>
                  <th className="py-2 font-medium">Claude 터미널</th>
                  <th className="py-2 font-medium">Gemini 터미널</th>
                </tr>
              </thead>
              <tbody>
                {status.services.map((service) => (
                  <tr key={service.id} className="h-12 border-b border-border/60">
                    <th scope="row" className="text-left font-medium">
                      {service.name}
                    </th>
                    {(['claude', 'antigravity'] as const).map((agent) => (
                      <td key={agent}>
                        <StateCell
                          service={service}
                          agent={agent}
                          unread={status.unread.includes(agent)}
                          onSignIn={setSignIn}
                          onChanged={refresh}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-sm text-muted-foreground">
              {busy
                ? '서비스마다 연결이 되는지 확인하고 있습니다. 10초쯤 걸립니다'
                : '연결 상태를 아직 읽지 못했습니다'}
            </p>
          )}
          {signIn ? (
            <OnboardingInlineCommandTerminal
              key={signIn.command}
              command={signIn.command}
              title={`${signIn.name} 로그인`}
              description="아래 명령에서 Enter를 누르면 브라우저가 열립니다. 허용한 뒤 이 창으로 돌아와 주세요"
              ariaLabel={`${signIn.name} 로그인 터미널`}
              terminalHeightPx={180}
              onCommandFinished={(code) => {
                if (code === 0) {
                  setSignIn(null)
                }
                refresh()
              }}
            />
          ) : null}
        </section>
        {status && status.folderOnly.length > 0 ? (
          <section aria-label="한 폴더에서만 되는 연결">
            <h2 className="text-sm font-semibold">한 폴더에서만 되는 연결</h2>
            <p className="mb-2 text-sm break-keep text-muted-foreground">
              어떤 터미널은 되고 어떤 터미널은 안 되는 까닭입니다. 모든 폴더로 넓힐 수 있습니다
            </p>
            <ul className="divide-y divide-border rounded-lg border border-border">
              {status.folderOnly.map(({ server, folder }) => (
                <li
                  key={`${server}:${folder}`}
                  className="flex min-h-11 items-center gap-3 px-3 text-sm"
                >
                  <span className="font-medium">{server}</span>
                  <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                    {folder}
                  </span>
                  <Button size="xs" variant="outline" onClick={() => void widen(server, folder)}>
                    모든 폴더에서 쓰기
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        <p className="text-sm leading-relaxed break-keep text-muted-foreground">
          새로 연결한 뒤 이미 열려 있던 터미널에서 안 보이면, 그 창에 /mcp 를 입력해 다시 연결하거나
          창을 새로 열어 주세요
        </p>
      </div>
    </div>
  )
}
