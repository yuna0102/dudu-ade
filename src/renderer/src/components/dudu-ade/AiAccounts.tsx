import { useCallback, useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { AiAccount } from '../../../../shared/dudu-ade-connections'
import { OnboardingInlineCommandTerminal } from '../onboarding/OnboardingInlineCommandTerminal'

const ACCOUNTS: Record<AiAccount['id'], { name: string; login: string; page: string }> = {
  claude: { name: 'Claude', login: 'claude auth login', page: 'https://claude.com/claude-code' },
  antigravity: {
    name: 'Gemini (Antigravity)',
    login: 'agy login',
    page: 'https://antigravity.google'
  },
  codex: { name: 'Codex', login: 'codex login', page: 'https://openai.com/codex' },
  github: { name: 'GitHub', login: 'gh auth login', page: 'https://cli.github.com' }
}

export function useAiAccounts(): {
  accounts: AiAccount[] | null
  busy: boolean
  refresh: () => void
} {
  const [accounts, setAccounts] = useState<AiAccount[] | null>(null)
  const [busy, setBusy] = useState(false)
  const refresh = useCallback(() => {
    setBusy(true)
    void Promise.resolve(window.api.shell.duduAdeAiAccounts?.())
      .then((found) => setAccounts(found ?? []))
      .catch(() => setAccounts((before) => before ?? []))
      .finally(() => setBusy(false))
  }, [])
  useEffect(refresh, [refresh])
  return { accounts, busy, refresh }
}

/** Which AI accounts this Mac is already signed in to, and a place to sign in to the others. */
export function AiAccounts({
  accounts,
  busy,
  refresh
}: ReturnType<typeof useAiAccounts>): React.JSX.Element {
  const [signingIn, setSigningIn] = useState<AiAccount['id'] | null>(null)
  if (!accounts) {
    return <p className="text-sm text-muted-foreground">이 맥의 계정을 확인하고 있습니다</p>
  }
  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
        {accounts.map(({ id, installed, signedIn, who }) => (
          <li key={id} className="flex min-h-11 items-center gap-3 px-3 py-1.5 text-sm">
            <span
              className={cn(
                'size-2 shrink-0 rounded-full',
                signedIn ? 'bg-status-success' : 'bg-muted-foreground/40'
              )}
            />
            <span className="font-medium">{ACCOUNTS[id].name}</span>
            <span className="min-w-0 flex-1 truncate text-muted-foreground">
              {signedIn ? (who ?? '로그인됨') : installed ? '로그인이 필요합니다' : '설치 안 됨'}
            </span>
            {signedIn ? null : (
              <Button
                size="xs"
                variant="outline"
                onClick={() =>
                  installed
                    ? setSigningIn(signingIn === id ? null : id)
                    : void window.api.shell.openUrl(ACCOUNTS[id].page)
                }
              >
                {installed ? '로그인' : '설치 안내 보기'}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {signingIn ? (
        <OnboardingInlineCommandTerminal
          key={signingIn}
          command={ACCOUNTS[signingIn].login}
          title={`${ACCOUNTS[signingIn].name} 로그인`}
          description="아래 명령에서 Enter를 누르면 브라우저가 열립니다. 로그인을 마치면 이 창으로 돌아와 주세요"
          ariaLabel={`${ACCOUNTS[signingIn].name} 로그인 터미널`}
          terminalHeightPx={200}
          terminalTopMarginPx={4}
          onCommandFinished={(code) => {
            if (code === 0) {
              setSigningIn(null)
            }
            refresh()
          }}
        />
      ) : null}
      <Button
        size="xs"
        variant="ghost"
        className="self-start text-muted-foreground"
        disabled={busy}
        onClick={refresh}
      >
        <RefreshCw className={cn(busy && 'animate-spin')} />
        다시 확인
      </Button>
    </div>
  )
}
