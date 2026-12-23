import { useCallback, useEffect, useState } from 'react'
import { Copy, Link } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { remoteServerPairingFailureMessage } from '@/lib/remote-server-pairing-error-copy'
import { useAppStore } from '@/store'
import { selectAutoAdvertisedPairingAddress } from '../../../../shared/pairing-address-auto-selection'
import type { MacSetupStatus } from '../../../../shared/dudu-ade-connections'
import type { RuntimeAccessGrant } from '../../../../shared/runtime-access-grants'
import { defaultServerNameForAccessLink } from '../settings/runtime-server-default-name'
import { AiAccounts, type useAiAccounts } from './AiAccounts'
import { useDuduAdeStore } from './dudu-ade-store'
import { SetupRow } from './SetupRow'

const TAILSCALE = 'https://tailscale.com/download/mac'
const open = (url: string): void => void window.api.shell.openUrl(url)

/** Both Macs need the same Tailscale account; it is what lets them find each other outside the home network. */
function TailscaleRow({ status }: { status: MacSetupStatus | null }): React.JSX.Element {
  const others = status?.macs ?? []
  const online = others.filter((mac) => mac.online).map((mac) => mac.name)
  const [state, text] = !status
    ? (['busy', undefined] as const)
    : status.tailscale === 'missing'
      ? ([
          'todo',
          '두 맥을 안전하게 잇는 앱입니다. 두 맥에 모두 설치하고 같은 계정으로 로그인해 주세요'
        ] as const)
      : status.tailscale === 'off'
        ? (['todo', '설치되어 있지만 꺼져 있습니다. 메뉴 막대의 Tailscale을 켜 주세요'] as const)
        : online.length > 0
          ? (['done', `켜져 있습니다. 같은 계정에서 보이는 맥: ${online.join(', ')}`] as const)
          : others.length > 0
            ? (['todo', `${others[0].name}이 꺼져 있거나 인터넷에 연결되어 있지 않습니다`] as const)
            : ([
                'todo',
                '이 맥은 준비됐습니다. 다른 맥에도 Tailscale을 설치하고 같은 계정으로 로그인해 주세요'
              ] as const)
  return (
    <SetupRow state={state} title="Tailscale 켜기" text={text}>
      {status?.tailscale === 'missing' ? (
        <Button size="sm" variant="outline" className="self-start" onClick={() => open(TAILSCALE)}>
          Tailscale 받는 곳 열기
        </Button>
      ) : null}
    </SetupRow>
  )
}

/** The Mac that stays on: accounts, staying awake, and the link the other Mac opens. */
export function HostSteps({
  status,
  accounts
}: {
  status: MacSetupStatus | null
  accounts: ReturnType<typeof useAiAccounts>
}): React.JSX.Element {
  const [link, setLink] = useState<string | null>(null)
  const [making, setMaking] = useState(false)
  const [grants, setGrants] = useState<RuntimeAccessGrant[]>([])
  const signedIn = accounts.accounts?.some((entry) => entry.id !== 'github' && entry.signedIn)
  const loadGrants = useCallback(() => {
    void window.api.mobile
      .listRuntimeAccessGrants()
      .then((result) => setGrants(result.grants.filter((grant) => grant.lastSeenAt !== null)))
      .catch(() => undefined)
  }, [])
  useEffect(() => {
    loadGrants()
    // The other Mac shows up here as soon as it opens the link.
    const timer = setInterval(loadGrants, 4_000)
    return () => clearInterval(timer)
  }, [loadGrants])
  const make = async (): Promise<void> => {
    setMaking(true)
    try {
      const { interfaces } = await window.api.mobile.listNetworkInterfaces()
      const address = selectAutoAdvertisedPairingAddress(interfaces)
      if (!address) {
        toast.error('인터넷에 연결되어 있지 않아 링크를 만들지 못했습니다')
        return
      }
      const made = await window.api.mobile.getRuntimePairingUrl({
        address,
        rotate: true,
        reach: 'network'
      })
      if (!made.available) {
        toast.error(made.guidance ?? '연결 링크를 만들지 못했습니다. 앱을 다시 연 뒤 눌러 주세요')
        return
      }
      setLink(made.pairingUrl)
      await window.api.ui.writeClipboardText(made.pairingUrl)
      toast.success('연결 링크를 복사했습니다')
    } catch {
      toast.error('연결 링크를 만들지 못했습니다. 잠시 뒤 다시 눌러 주세요')
    } finally {
      setMaking(false)
    }
  }
  return (
    <ol className="flex flex-col gap-2">
      <SetupRow
        state={!accounts.accounts ? 'busy' : signedIn ? 'done' : 'todo'}
        title="AI 계정 로그인"
        text="일은 이 맥에서 하므로 이 맥에만 로그인하면 됩니다. 이미 로그인된 계정은 그대로 씁니다"
      >
        <AiAccounts {...accounts} />
      </SetupRow>
      <TailscaleRow status={status} />
      <SetupRow
        state={!status ? 'busy' : status.staysAwake ? 'done' : 'todo'}
        title="잠들지 않게 하기"
        text={
          status?.staysAwake
            ? '전원에 연결된 동안 잠들지 않습니다'
            : '맥이 잠들면 다른 맥에서 연결할 수 없습니다. 에너지 설정에서 "디스플레이가 꺼져 있을 때 자동으로 잠자지 않게 하기"를 켜 주세요'
        }
      >
        {status && !status.staysAwake ? (
          <Button
            size="sm"
            variant="outline"
            className="self-start"
            onClick={() => void window.api.shell.duduAdeOpenSleepSettings?.(status.laptop)}
          >
            설정 열기
          </Button>
        ) : null}
      </SetupRow>
      <SetupRow
        state={grants.length > 0 ? 'done' : 'todo'}
        title="연결 링크 보내기"
        text={
          grants.length > 0
            ? `연결된 기기: ${grants.length}대. 맥을 더 연결할 때만 링크를 새로 만드세요`
            : '링크를 만들어 다른 맥에 붙여 넣습니다. AirDrop이나 내 메모로 보내세요. 이 링크로 이 맥의 터미널을 쓸 수 있으니 비밀번호처럼 다뤄 주세요'
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" disabled={making} onClick={() => void make()}>
            <Link />
            {link ? '링크 새로 만들기' : '연결 링크 만들기'}
          </Button>
          {link ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                void window.api.ui
                  .writeClipboardText(link)
                  .then(() => toast.success('연결 링크를 복사했습니다'))
              }
            >
              <Copy />
              다시 복사
            </Button>
          ) : null}
        </div>
      </SetupRow>
    </ol>
  )
}

/** The Mac that is carried around: Tailscale, then the link. AI accounts stay on the other Mac. */
export function ClientSteps({
  status,
  onDone
}: {
  status: MacSetupStatus | null
  onDone: () => void
}): React.JSX.Element {
  const environments = useAppStore((s) => s.runtimeEnvironments)
  const [link, setLink] = useState('')
  const [joining, setJoining] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const show = (id: string): void => {
    const store = useDuduAdeStore.getState()
    store.setBoardHost(id)
    store.openPanel('board')
    onDone()
  }
  const join = async (): Promise<void> => {
    const code = link.trim()
    const name =
      status?.macs.find((mac) => mac.online)?.name ??
      defaultServerNameForAccessLink(code, environments)
    const taken = environments.some((entry) => entry.name === name)
    setJoining(true)
    setFailure(null)
    try {
      const result = await window.api.runtimeEnvironments.verifyAndAddFromPairingCode({
        name: (taken ? defaultServerNameForAccessLink(code, environments) : name) || '일하는 맥',
        pairingCode: code
      })
      if (!result.ok) {
        setFailure(remoteServerPairingFailureMessage(result))
        return
      }
      const store = useAppStore.getState()
      store.setRuntimeEnvironments(await window.api.runtimeEnvironments.list())
      await store.readRuntimeHostStatusSnapshots()
      toast.success(`${result.environment.name}에 연결했습니다`)
      show(result.environment.id)
    } catch {
      setFailure('연결하지 못했습니다. 일하는 맥이 켜져 있는지, 링크를 끝까지 붙였는지 봐 주세요')
    } finally {
      setJoining(false)
    }
  }
  return (
    <ol className="flex flex-col gap-2">
      <TailscaleRow status={status} />
      <SetupRow
        state="done"
        title="AI 로그인은 건너뛰어도 됩니다"
        text="AI는 일하는 맥의 계정을 씁니다. 이 맥에서도 따로 일할 때만 로그인하세요"
      />
      {environments.map((entry) => (
        <SetupRow key={entry.id} state="done" title={`${entry.name}에 연결되어 있습니다`}>
          <Button size="sm" className="self-start" onClick={() => show(entry.id)}>
            그 맥의 보드 열기
          </Button>
        </SetupRow>
      ))}
      <SetupRow
        state={environments.length > 0 ? 'done' : 'todo'}
        title={environments.length > 0 ? '다른 맥 더 연결하기' : '연결 링크 붙여 넣기'}
        text="일하는 맥에서 Dudu ADE를 열고 보드 왼쪽 위의 맥 이름 > 맥 연결 안내 > 연결 링크 만들기를 누르면 링크가 복사됩니다"
      >
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            void join()
          }}
        >
          <Input
            value={link}
            type="password"
            autoComplete="off"
            aria-label="연결 링크"
            placeholder="링크 붙여 넣기"
            onChange={(event) => setLink(event.target.value)}
          />
          <Button type="submit" disabled={joining || link.trim() === ''}>
            {joining ? '연결하는 중' : '연결하기'}
          </Button>
        </form>
        {failure ? (
          <p role="alert" className="text-sm break-keep text-destructive">
            {failure}
          </p>
        ) : null}
      </SetupRow>
    </ol>
  )
}
