import { useEffect, useState } from 'react'
import { GitBranch } from 'lucide-react'
import { useAppStore } from '@/store'
import { findWorktreeById } from '@/store/slices/worktree-helpers'
import type { GitBranchInfo } from '../../../../shared/dudu-ade-code-board'
import type { GitStatusResult } from '../../../../shared/git-status-types'
import { agoText } from './outside-tools'
import { useWorktreeChoices, WorktreeOptions } from './worktree-choices'

const GIT_REFRESH_MS = 15_000

/**
 * Card: a workspace and any local branch of its repo. The checked-out branch shows changed files; another branch
 * shows its last commit and how far it is from its remote.
 */
export function GitStatusBody({
  worktreeId,
  branch,
  onWorktree,
  onBranch
}: {
  worktreeId: string | undefined
  branch: string | undefined
  onWorktree: (worktreeId: string) => void
  onBranch: (branch: string | undefined) => void
}): React.JSX.Element {
  const worktreesByRepo = useAppStore((s) => s.worktreesByRepo)
  const choices = useWorktreeChoices()
  const worktree = worktreeId ? findWorktreeById(worktreesByRepo, worktreeId) : undefined
  const [status, setStatus] = useState<GitStatusResult | null>(null)
  const [branches, setBranches] = useState<GitBranchInfo[]>([])
  const [failed, setFailed] = useState(false)
  // When the branch list was read, so "n분 전" is measured from a fixed point.
  const [now, setNow] = useState(0)
  const path = worktree?.path
  useEffect(() => {
    if (!path) {
      return
    }
    let cancelled = false
    const load = (): void => {
      if (document.hidden) {
        return
      }
      void (window.api.git.status({ worktreePath: path }) as Promise<GitStatusResult>)
        .then((result) => {
          if (!cancelled) {
            setStatus(result)
            setFailed(false)
          }
        })
        .catch(() => !cancelled && setFailed(true))
      void window.api.shell
        .duduAdeGitBranches?.(path)
        .then((list) => {
          if (!cancelled) {
            setBranches(list)
            setNow(Date.now())
          }
        })
        .catch(() => undefined)
    }
    load()
    const interval = setInterval(load, GIT_REFRESH_MS)
    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [path])
  const current =
    branches.find((b) => b.current)?.name ?? status?.branch?.replace(/^refs\/heads\//, '')
  const picked = branch && branch !== current ? branches.find((b) => b.name === branch) : undefined

  return (
    <div className="flex h-full flex-col gap-2 overflow-auto scrollbar-sleek p-2.5 text-xs">
      <select
        className="h-6 rounded border border-border bg-background px-1 text-xs"
        value={worktreeId ?? ''}
        onChange={(event) => {
          onWorktree(event.target.value)
          onBranch(undefined)
        }}
      >
        <option value="">워크스페이스 선택</option>
        <WorktreeOptions choices={choices} value={(choice) => choice.id} />
      </select>
      {worktree && branches.length > 1 && (
        <select
          className="h-6 rounded border border-border bg-background px-1 font-mono text-xs"
          value={picked?.name ?? current ?? ''}
          onChange={(event) =>
            onBranch(event.target.value === current ? undefined : event.target.value)
          }
          aria-label="브랜치"
          title="이 저장소의 로컬 브랜치, 최근 커밋 순"
        >
          {branches.map((b) => (
            <option key={b.name} value={b.name}>
              {`${b.name}${b.current ? ' (체크아웃됨)' : ''}`}
            </option>
          ))}
        </select>
      )}
      {!worktree ? null : failed ? (
        <div className="text-muted-foreground">Git 상태를 불러오지 못했습니다</div>
      ) : picked ? (
        <>
          <div className="flex items-center gap-1.5 font-mono">
            <GitBranch className="size-3.5" />
            <span className="truncate font-medium">{picked.name}</span>
          </div>
          <div className="flex flex-wrap gap-1.5 text-2xs text-muted-foreground">
            {picked.gone ? (
              <span>원격 브랜치가 지워졌습니다</span>
            ) : picked.upstream ? (
              <span>{`${picked.upstream} 대비 올릴 커밋 ${picked.ahead}, 받을 커밋 ${picked.behind}`}</span>
            ) : (
              <span>원격 브랜치 없음</span>
            )}
          </div>
          <div className="rounded border border-border p-1.5 text-2xs">
            <div className="text-muted-foreground">{`마지막 커밋 ${agoText(picked.at, now)}`}</div>
            <div className="truncate" title={picked.subject}>
              {picked.subject}
            </div>
          </div>
          <div className="text-2xs text-muted-foreground">
            {`이 폴더에는 ${current ?? '다른 브랜치'} 가 체크아웃되어 있어, 변경 파일은 그 브랜치에서만 보입니다.`}
          </div>
        </>
      ) : !status ? (
        <div className="h-4 w-24 animate-pulse rounded bg-muted" />
      ) : (
        <>
          <div className="flex items-center gap-1.5 font-mono">
            <GitBranch className="size-3.5" />
            <span className="truncate font-medium">{status.branch ?? status.head ?? '-'}</span>
          </div>
          <div className="flex flex-wrap gap-1.5 text-2xs text-muted-foreground">
            <span>{`변경 파일 ${status.statusLength ?? status.entries.length}개`}</span>
            {status.upstreamStatus?.hasUpstream ? (
              <span>{`올릴 커밋 ${status.upstreamStatus.ahead}, 받을 커밋 ${status.upstreamStatus.behind}`}</span>
            ) : (
              <span>원격 브랜치 없음</span>
            )}
          </div>
          <div className="flex flex-col gap-0.5 font-mono text-2xs">
            {status.entries.slice(0, 30).map((entry) => (
              <div key={`${entry.path}:${entry.status}`} className="truncate" title={entry.path}>
                <span className="text-muted-foreground">
                  {entry.status.slice(0, 1).toUpperCase()}{' '}
                </span>
                {entry.path}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
