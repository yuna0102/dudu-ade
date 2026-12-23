import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronRight, Plus, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { useShallow } from 'zustand/react/shallow'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { selectFolderWorkspaces, selectWorktreesByRepo } from '@/store/workspace-record-selectors'
import { useAiVaultSessionLaunchActions } from '@/components/right-sidebar/ai-vault-session-launch-actions'
import { useAppStore } from '@/store'
import { aiVaultAgentLabel, type AiVaultSession } from '../../../../shared/ai-vault-types'
import { toRuntimeExecutionHostId } from '../../../../shared/execution-host'
import { formatRelativeKo, useNowEveryMinute } from './asset-time-label'
import { uniqueWindowName } from './board-create'
import { paneKeyOf } from './board-agent-labels'
import { useBoardLive } from './board-live'
import { focusWhenListed } from './focus-when-listed'
import { useBoardHostName } from './BoardHostPicker'
import { useDuduAdeStore } from './dudu-ade-store'
import { launchAgentWindow } from './launch-agent-window'
import { memberLabel, memberOf, relayRoster } from './relay'
import { runningAgents } from './running-agents'
import { groupSessions, sessionTime, useSessionLedger } from './session-ledger'
import { useWorktreeChoices } from './worktree-choices'

const LIMIT = 300
const FIRST = 4

/** Earlier conversations of the Mac the board shows, under the window each ran in. */
export function SessionsPanel(): React.JSX.Element {
  const hostId = useDuduAdeStore((s) => s.boardHostId)
  const hostName = useBoardHostName()
  const windowOf = useSessionLedger((s) => s.windowOf)
  const activeWorktreeId = useAppStore((s) => s.activeWorktreeId)
  const workspaces = useWorktreeChoices()
  const targetState = useAppStore(
    useShallow((s) => ({
      projects: s.projects,
      settings: s.settings,
      folderWorkspaces: selectFolderWorkspaces(s),
      projectGroups: s.projectGroups,
      repos: s.repos,
      worktreesByRepo: selectWorktreesByRepo(s)
    }))
  )
  const { handleResume } = useAiVaultSessionLaunchActions({
    activeWorktree: null,
    activeWorktreeId: activeWorktreeId ?? workspaces[0]?.id ?? null,
    targetState,
    agentCmdOverrides: targetState.settings?.agentCmdOverrides,
    // Asks before risky steps like the board's new windows, not the skip-all default for other launches.
    agentArgs: ''
  })
  const [sessions, setSessions] = useState<AiVaultSession[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set())
  const [all, setAll] = useState<ReadonlySet<string>>(new Set())
  const now = useNowEveryMinute()
  const { terminals } = useBoardLive()
  const models = useDuduAdeStore((s) => s.terminalModels)

  const load = useCallback(
    (force: boolean) => {
      setFailed(false)
      setSessions(null)
      let live = true
      void window.api.aiVault
        .listSessions({
          limit: LIMIT,
          force,
          executionHostScope: hostId ? toRuntimeExecutionHostId(hostId) : 'local'
        })
        .then((result) => live && !result.cancelled && setSessions(result.sessions))
        .catch(() => live && setFailed(true))
      return () => {
        live = false
      }
    },
    [hostId]
  )
  useEffect(() => load(false), [load])
  const groups = useMemo(
    () => groupSessions(sessions ?? [], windowOf, search),
    [sessions, windowOf, search]
  )
  const toggle = (set: ReadonlySet<string>, name: string): Set<string> => {
    const next = new Set(set)
    if (!next.delete(name)) {
      next.add(name)
    }
    return next
  }
  const resume = async (session: AiVaultSession): Promise<void> => {
    // Two windows writing one conversation would tangle it, so an open one is only shown.
    const processes = await (
      window.api.shell.duduAdeTerminalAgentModels?.() ?? Promise.resolve({})
    ).catch(() => ({}))
    const { agentStatusByPaneKey, paneForegroundAgentByPaneKey } = useAppStore.getState()
    const running = runningAgents(processes, paneForegroundAgentByPaneKey ?? {})
    const open = terminals.find((t) => {
      const key = paneKeyOf(t)
      return (
        running.has(key) &&
        [
          models[key]?.sessionId,
          models[key]?.resumeId,
          agentStatusByPaneKey[key]?.providerSession?.id
        ].includes(session.sessionId)
      )
    })
    if (open) {
      useDuduAdeStore.getState().focusCard(open.key)
      return
    }
    const before = new Set(terminals.map((t) => t.key))
    handleResume(session)
    toast('세션을 여는 중입니다')
    void focusWhenListed((t) => !before.has(t.key))
  }
  const start = (memberId: string): void => {
    const workspace = workspaces.find((entry) => entry.id === activeWorktreeId) ?? workspaces[0]
    const member = memberOf(memberId)
    const names = new Set(Object.values(useDuduAdeStore.getState().board.names ?? {}))
    const tab =
      workspace &&
      launchAgentWindow({
        agent: member.agent,
        model: member.model,
        worktreeId: workspace.id,
        name: uniqueWindowName('새 작업', names),
        prompt: ''
      })
    if (tab) {
      useDuduAdeStore.getState().setBoardHost(null)
      void focusWhenListed((t) => t.tabId === tab)
      toast(`${workspace.label}에 새 세션을 열었습니다`)
    } else {
      toast.error('새 세션을 열지 못했습니다. 작업 공간을 확인해 주세요')
    }
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-col gap-2 border-b border-border p-2">
        <div className="flex items-center gap-1">
          <span className="min-w-0 flex-1 truncate px-0.5 text-xs font-semibold">
            {hostName}에서 이어 할 세션
          </span>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="xs">
                <Plus />새 세션
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {relayRoster().map((member) => (
                <DropdownMenuItem key={member.id} onSelect={() => start(member.id)}>
                  <span className="flex flex-col">
                    {memberLabel(member.id)}
                    <span className="text-2xs text-muted-foreground">{member.good}</span>
                  </span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label="세션 새로고침"
            title="새로고침"
            disabled={sessions === null && !failed}
            onClick={() => load(true)}
          >
            <RefreshCw className={cn(sessions === null && !failed && 'animate-spin')} />
          </Button>
        </div>
        <input
          type="search"
          aria-label="세션 찾기"
          placeholder="터미널이나 대화 제목 찾기"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="h-7 rounded-md border border-border bg-background px-2 text-xs outline-none focus:border-ring"
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-sleek p-2">
        {failed ? (
          <p className="px-1 text-xs text-muted-foreground">
            세션 목록을 읽지 못했습니다. 연결을 확인하고 새로고침해 주세요
          </p>
        ) : sessions === null ? (
          <p className="px-1 text-xs text-muted-foreground">세션을 읽고 있습니다</p>
        ) : groups.length === 0 ? (
          <p className="px-1 text-xs text-muted-foreground">
            {search ? '찾는 세션이 없습니다' : '이어 할 세션이 없습니다'}
          </p>
        ) : null}
        {groups.map((group, index) => {
          const expanded =
            search !== '' || (index === 0 ? !open.has(group.name) : open.has(group.name))
          const rows = all.has(group.name) ? group.sessions : group.sessions.slice(0, FIRST)
          return (
            <section key={group.name} className="mb-1">
              <button
                type="button"
                aria-expanded={expanded}
                onClick={() => setOpen(toggle(open, group.name))}
                className="flex h-8 w-full items-center gap-1.5 rounded-md px-1 text-left text-xs font-semibold hover:bg-muted/60"
              >
                <ChevronRight
                  className={cn('size-3.5 shrink-0 transition-transform', expanded && 'rotate-90')}
                />
                <span className="min-w-0 flex-1 truncate">{group.name}</span>
                <span className="font-normal text-muted-foreground tabular-nums">
                  {group.sessions.length}
                </span>
              </button>
              {expanded ? (
                <ul className="mb-2 ml-2 border-l border-border pl-2">
                  {rows.map((session) => (
                    <li key={session.id}>
                      <button
                        type="button"
                        title="이 세션 이어서 열기"
                        onClick={() => void resume(session)}
                        className="flex w-full flex-col gap-0.5 rounded-md px-2 py-1.5 text-left hover:bg-muted/60"
                      >
                        <span className="line-clamp-2 text-xs break-words">{session.title}</span>
                        <span className="text-2xs text-muted-foreground">
                          {aiVaultAgentLabel(session.agent)},{' '}
                          {formatRelativeKo(sessionTime(session), now)}, 대화 {session.messageCount}
                          개
                        </span>
                      </button>
                    </li>
                  ))}
                  {group.sessions.length > rows.length ? (
                    <li>
                      <Button
                        size="xs"
                        variant="ghost"
                        onClick={() => setAll(toggle(all, group.name))}
                      >
                        {group.sessions.length - rows.length}개 더 보기
                      </Button>
                    </li>
                  ) : null}
                </ul>
              ) : null}
            </section>
          )
        })}
      </div>
    </div>
  )
}
