import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, Laptop, Monitor, Square, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import type { MacSetupStatus } from '../../../../shared/dudu-ade-connections'
import { AiAccounts, useAiAccounts } from './AiAccounts'
import { ClientSteps, HostSteps } from './MacLinkSteps'
import { useMacSetup, type MacRole } from './mac-setup-store'

const ROLES: { id: MacRole; icon: LucideIcon; title: string; text: string }[] = [
  {
    id: 'host',
    icon: Monitor,
    title: '일하는 맥',
    text: '늘 켜 두는 맥입니다. AI와 터미널이 여기서 돕니다'
  },
  {
    id: 'client',
    icon: Laptop,
    title: '이어 쓰는 맥',
    text: '들고 다니는 맥입니다. 일하는 맥의 화면을 그대로 이어 씁니다'
  },
  { id: 'single', icon: Square, title: '맥 한 대만 씁니다', text: 'AI 계정만 확인합니다' }
]

function Setup(): React.JSX.Element {
  const { role, setRole, close } = useMacSetup()
  const accounts = useAiAccounts()
  const [status, setStatus] = useState<MacSetupStatus | null>(null)
  const look = useCallback(() => {
    void window.api.shell
      .duduAdeMacSetup?.()
      .then(setStatus)
      .catch(() => undefined)
  }, [])
  useEffect(() => {
    look()
    // Ticks follow what the user does in Tailscale and System Settings.
    const timer = setInterval(look, 5_000)
    return () => clearInterval(timer)
  }, [look])
  const suggested: MacRole | null = status ? (status.laptop ? 'client' : 'host') : null
  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {role ? ROLES.find((entry) => entry.id === role)?.title : '이 맥을 어떻게 쓰나요?'}
        </DialogTitle>
        <DialogDescription>
          {role
            ? '위에서부터 하나씩 하면 됩니다. 끝난 것은 저절로 표시됩니다'
            : `${status ? `${status.name}의 ` : ''}역할을 고르면 필요한 것만 차례로 안내합니다`}
        </DialogDescription>
      </DialogHeader>
      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-sleek pr-2">
        {role === 'host' ? (
          <HostSteps status={status} accounts={accounts} />
        ) : role === 'client' ? (
          <ClientSteps status={status} onDone={close} />
        ) : role === 'single' ? (
          <AiAccounts {...accounts} />
        ) : (
          <ul className="flex flex-col gap-2">
            {ROLES.map(({ id, icon: Icon, title, text }) => (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => setRole(id)}
                  className="flex w-full items-center gap-4 rounded-xl border border-border p-4 text-left hover:bg-accent"
                >
                  <Icon className="size-6 shrink-0 text-ring" />
                  <span className="flex-1">
                    <span className="block text-sm font-semibold">{title}</span>
                    <span className="block text-sm text-muted-foreground">{text}</span>
                  </span>
                  {suggested === id ? (
                    <span className="shrink-0 text-xs text-ring">이 맥에 추천</span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <DialogFooter>
        {role ? (
          <Button variant="ghost" onClick={() => setRole(null)}>
            <ArrowLeft />
            역할 다시 고르기
          </Button>
        ) : null}
        <Button variant={role ? 'default' : 'ghost'} onClick={close}>
          {role ? '마치기' : '나중에 하기'}
        </Button>
      </DialogFooter>
    </>
  )
}

/** First run and later from the Mac menu: which accounts are here, and how two Macs become one. */
export function MacSetupDialog(): React.JSX.Element {
  const open = useMacSetup((s) => s.open)
  const close = useMacSetup((s) => s.close)
  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className="flex max-h-[88vh] flex-col sm:max-w-xl">
        {open ? <Setup /> : null}
      </DialogContent>
    </Dialog>
  )
}
