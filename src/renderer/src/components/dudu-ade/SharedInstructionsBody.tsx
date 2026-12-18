import { useEffect, useState } from 'react'
import { ArrowDown, Check, FileText, Link2, RefreshCw, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useAppStore } from '@/store'
import type { SharedInstructionStatus } from '../../../../shared/dudu-ade-shared-instructions'
import { SharedFileEditor } from './SharedFileEditor'
import { useWorktreeChoices, WorktreeOptions } from './worktree-choices'

const AGENTS = (status: SharedInstructionStatus) => [
  {
    name: 'Claude',
    file: 'CLAUDE.md',
    tone: 'border-orange-400/70',
    ok: status.claude.imports,
    how: status.claude.exists
      ? status.claude.imports
        ? '@AGENTS.md 가져옴'
        : '가져오기 줄 없음'
      : '파일 없음'
  },
  {
    name: 'Gemini (Antigravity)',
    file: 'GEMINI.md',
    tone: 'border-sky-400/70',
    ok: status.agents || status.gemini.imports,
    how: status.agents
      ? status.gemini.exists
        ? 'AGENTS.md 직접 읽음, GEMINI.md 도 적용'
        : 'AGENTS.md 직접 읽음'
      : status.gemini.exists
        ? status.gemini.imports
          ? '@AGENTS.md 가져옴'
          : '가져오기 줄 없음'
        : '파일 없음'
  },
  {
    name: 'Codex',
    file: 'AGENTS.md',
    tone: 'border-emerald-400/70',
    ok: status.agents,
    how: '직접 읽음'
  }
]

/** One AGENTS.md all AIs share: CLAUDE.md and GEMINI.md import it, Codex reads it as is. Shows and fixes the links. */
export function SharedInstructionsBody({
  repoPath,
  onRepo
}: {
  repoPath: string | undefined
  onRepo: (repoPath: string) => void
}): React.JSX.Element {
  const repos = useWorktreeChoices()
  const activeWorktreeId = useAppStore((s) => s.activeWorktreeId)
  const path =
    repoPath ?? repos.find((repo) => repo.id === activeWorktreeId)?.path ?? repos[0]?.path
  const [status, setStatus] = useState<SharedInstructionStatus | null>(null)
  const [tick, setTick] = useState(0)
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  useEffect(() => {
    let cancelled = false
    setStatus(null)
    if (path) {
      void window.api.shell
        .duduAdeSharedInstructions?.(path)
        .then((next) => !cancelled && setStatus(next ?? null))
        .catch(() => undefined)
    }
    return () => {
      cancelled = true
    }
  }, [path, tick])

  const link = (): void => {
    if (!path) {
      return
    }
    setBusy(true)
    void window.api.shell
      .duduAdeLinkSharedInstructions?.(path)
      .then((next) => setStatus(next ?? null))
      .catch(() => undefined)
      .finally(() => setBusy(false))
  }
  const agents = status ? AGENTS(status) : []
  const allLinked = agents.length > 0 && agents.every((agent) => agent.ok)

  return (
    <div className="flex h-full min-h-0 flex-col text-xs">
      <div className="flex shrink-0 items-center gap-1.5 border-b border-border px-2 py-1">
        <select
          className="h-6 min-w-0 flex-1 rounded border border-border bg-background px-1 text-xs"
          value={path ?? ''}
          onChange={(event) => onRepo(event.target.value)}
          aria-label="저장소"
        >
          <WorktreeOptions choices={repos} value={(choice) => choice.path} />
        </select>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="새로 고침"
          title="새로 고침"
          onClick={() => setTick((t) => t + 1)}
        >
          <RefreshCw />
        </Button>
      </div>
      {editing && path ? (
        <SharedFileEditor
          repo={path}
          name={editing}
          onClose={() => setEditing(null)}
          onStatus={setStatus}
        />
      ) : !status ? (
        <div className="p-3 text-muted-foreground">
          {path ? '확인하는 중입니다' : '저장소를 골라 주세요'}
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col items-center gap-2 overflow-auto scrollbar-sleek p-3">
          <button
            type="button"
            onClick={() => setEditing('AGENTS.md')}
            title="눌러서 공통 지침 고치기"
            className={cn(
              'flex items-center gap-2 rounded-xl border-2 px-3 py-2 text-left hover:bg-muted/50',
              status.agents ? 'border-primary' : 'border-dashed border-border text-muted-foreground'
            )}
          >
            <FileText className="size-4 text-primary" />
            <div>
              <div className="font-semibold">AGENTS.md</div>
              <div className="text-2xs text-muted-foreground">
                {status.agents ? '공통 지침 원본' : '아직 없음'}
              </div>
            </div>
          </button>
          <ArrowDown className="size-4 text-muted-foreground" />
          <div className="grid w-full grid-cols-3 gap-1.5">
            {agents.map((agent) => (
              <button
                type="button"
                onClick={() => setEditing(agent.file)}
                title={`눌러서 ${agent.file} 고치기`}
                key={agent.name}
                className={cn(
                  'rounded-lg border-2 p-2 text-left hover:bg-muted/50',
                  agent.ok ? agent.tone : 'border-dashed border-border'
                )}
              >
                <div className="flex items-center gap-1 font-semibold">
                  {agent.ok ? (
                    <Check className="size-3 text-primary" />
                  ) : (
                    <X className="size-3 text-destructive" />
                  )}
                  {agent.name}
                </div>
                <div className="text-2xs text-muted-foreground">{agent.file}</div>
                <div className="text-2xs">{agent.how}</div>
              </button>
            ))}
          </div>
          <p className="text-2xs text-muted-foreground">
            규칙은 AGENTS.md 한 곳에만 적고, 모델별 파일에는 그 모델만의 규칙을 둡니다.
          </p>
          {!allLinked && (
            <Button
              size="xs"
              onClick={link}
              disabled={busy}
              title="없는 파일은 만들고, 있는 파일에는 끝에 @AGENTS.md 한 줄만 더합니다"
            >
              <Link2 />
              공유 연결 만들기
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
