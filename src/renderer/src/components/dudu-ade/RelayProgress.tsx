import { GitFork } from 'lucide-react'
import type { AgentActivity } from '../../../../shared/dudu-ade-code-board'
import { SUB_ACTIVE_MS } from './relay-flow-layout'

const ago = (at: number, now: number): string => {
  const sec = Math.max(0, Math.round((now - at) / 1000))
  return sec < 60
    ? `${sec}초 전`
    : sec < 3600
      ? `${Math.round(sec / 60)}분 전`
      : `${Math.round(sec / 3600)}시간 전`
}

const STATUS: Record<string, string> = {
  working: '작업 중',
  permission: '사용자 확인 대기',
  monitoring: '지켜보는 중',
  done: '끝남',
  active: '대기 중',
  failed: '오류',
  interrupted: '중단됨'
}

/** What a window or sub-agent is doing now: status, the task it was given, files it touched lately, live sub-agents. */
export function RelayProgress({
  title,
  status,
  entries,
  now
}: {
  title: string
  status?: string
  /** Activity of this window (own agent and sub-agents), or of one sub-agent. */
  entries: AgentActivity[]
  now: number
}): React.JSX.Element {
  const own =
    entries.find((entry) => !entry.subagent) ?? (entries.length === 1 ? entries[0] : undefined)
  const subs = entries.filter(
    (entry) => entry.subagent && entry !== own && now - entry.lastAt < SUB_ACTIVE_MS
  )
  const files = (own?.files ?? []).toSorted((a, b) => b.at - a.at).slice(0, 6)
  return (
    <div className="flex min-w-0 flex-col gap-1.5 rounded-lg border border-border p-2 text-xs">
      <div className="flex items-center gap-2">
        <span className="font-semibold">{`${title} 진행 상황`}</span>
        {status && (
          <span className="rounded-full bg-muted px-1.5 text-2xs">{STATUS[status] ?? status}</span>
        )}
        {own && (
          <span className="ml-auto text-2xs text-muted-foreground">{`마지막 활동 ${ago(own.lastAt, now)}`}</span>
        )}
      </div>
      {own?.subagent && <div className="text-2xs">{`맡은 일: ${own.subagent.description}`}</div>}
      {own && (
        <div className="truncate text-2xs text-muted-foreground">{`${own.repoName}, ${own.branch}`}</div>
      )}
      {files.length > 0 ? (
        <ul className="flex flex-col gap-0.5 text-2xs">
          {files.map((file) => (
            <li key={file.path} className="flex gap-2">
              <span className="min-w-0 flex-1 truncate font-mono" title={file.path}>
                {file.path}
              </span>
              <span className="shrink-0 text-muted-foreground">{ago(file.at, now)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="text-2xs text-muted-foreground">
          {own
            ? '아직 고친 파일이 없습니다'
            : '이 창의 작업 기록을 읽을 수 없습니다(Claude 창만 기록을 읽습니다). 창으로 이동해 확인해 주세요'}
        </div>
      )}
      {subs.length > 0 && (
        <div className="flex flex-col gap-0.5 border-t border-border pt-1 text-2xs">
          {subs.map((sub) => (
            <div key={sub.subagent?.id} className="flex items-center gap-1.5">
              <GitFork className="size-3 text-primary" />
              <span className="min-w-0 flex-1 truncate">{sub.subagent?.description}</span>
              <span className="text-muted-foreground">{ago(sub.lastAt, now)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
