import { memo, useEffect, useState } from 'react'
import {
  CheckSquare,
  Columns3,
  ExternalLink,
  FileBox,
  FileText,
  GitBranch,
  Globe,
  RotateCw,
  StickyNote,
  Type,
  FileCode2,
  GitGraph,
  Share2,
  Bell,
  Plug,
  Image as ImageIcon
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAppStore } from '@/store'
import { findWorktreeById } from '@/store/slices/worktree-helpers'
import { cn } from '@/lib/utils'
import type { GitStatusResult } from '../../../../shared/git-status-types'
import type { BoardCardGeometry, BoardNote } from './board-layout-state'
import { BoardCardFrame } from './BoardCardFrame'
import { Checklist, Kanban, WebTile } from './BoardNoteBodies'
import { BoardArtifactBody } from './BoardArtifactBody'
import { CodeFileBody } from './CodeFileBody'
import { useWorktreeChoices, WorktreeOptions } from './worktree-choices'
import { GitGraphBody } from './GitGraphBody'
import { SharedInstructionsBody } from './SharedInstructionsBody'
import { DecisionsBody } from './DecisionsBody'
import { ToolsBody } from './ToolsBody'
import { ImageBody } from './ImageBody'
import { BoardMarkdownBody } from './BoardMarkdownBody'
import type { BoardCardChange } from './use-board-card-drag'
import { DUDU_ADE_COPY } from './dudu-ade-copy'
import { useDuduAdeStore } from './dudu-ade-store'

const STICKY_COLORS = ['#FFF4B8', '#FFD9E1', '#D7F5E3', '#DCE8FF', '#EDE3FF']
const GIT_REFRESH_MS = 15_000

const KIND_META: Record<BoardNote['kind'], { label: string; icon: typeof StickyNote }> = {
  sticky: { label: '스티커 메모', icon: StickyNote },
  text: { label: '텍스트', icon: Type },
  checklist: { label: '체크리스트', icon: CheckSquare },
  kanban: { label: '칸반', icon: Columns3 },
  web: { label: '웹 타일', icon: Globe },
  git: { label: 'Git', icon: GitBranch },
  artifact: { label: '아티팩트', icon: FileBox },
  markdown: { label: 'MD 문서', icon: FileText },
  code: { label: '코드 파일', icon: FileCode2 },
  gitgraph: { label: 'Git 흐름', icon: GitGraph },
  shared: { label: '공유 지침', icon: Share2 },
  decisions: { label: '결정 대기', icon: Bell },
  tools: { label: '외부 툴 상태', icon: Plug },
  image: { label: '이미지', icon: ImageIcon }
}

export function noteKindLabel(kind: BoardNote['kind']): string {
  return KIND_META[kind].label
}

/** Text that saves on blur, so typing does not write storage on every key. */
function DraftTextarea({
  value,
  onSave,
  className,
  placeholder,
  style
}: {
  value: string
  onSave: (value: string) => void
  className?: string
  placeholder?: string
  style?: React.CSSProperties
}): React.JSX.Element {
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])
  return (
    <textarea
      className={cn('h-full w-full resize-none bg-transparent p-3 outline-none', className)}
      style={style}
      value={draft}
      placeholder={placeholder}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => draft !== value && onSave(draft)}
    />
  )
}

function GitStatusBody({
  worktreeId,
  onWorktree
}: {
  worktreeId: string | undefined
  onWorktree: (worktreeId: string) => void
}): React.JSX.Element {
  const worktreesByRepo = useAppStore((s) => s.worktreesByRepo)
  const choices = useWorktreeChoices()
  const worktree = worktreeId ? findWorktreeById(worktreesByRepo, worktreeId) : undefined
  const [status, setStatus] = useState<GitStatusResult | null>(null)
  const [failed, setFailed] = useState(false)
  const path = worktree?.path
  useEffect(() => {
    if (!path) {
      return
    }
    let cancelled = false
    const load = (): void => {
      void (window.api.git.status({ worktreePath: path }) as Promise<GitStatusResult>)
        .then((result) => {
          if (!cancelled) {
            setStatus(result)
            setFailed(false)
          }
        })
        .catch(() => !cancelled && setFailed(true))
    }
    load()
    const interval = setInterval(load, GIT_REFRESH_MS)
    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [path])
  return (
    <div className="flex h-full flex-col gap-2 overflow-auto scrollbar-sleek p-2.5 text-xs">
      <select
        className="h-6 rounded border border-border bg-background px-1 text-xs"
        value={worktreeId ?? ''}
        onChange={(event) => onWorktree(event.target.value)}
      >
        <option value="">워크스페이스 선택</option>
        <WorktreeOptions choices={choices} value={(choice) => choice.id} />
      </select>
      {!worktree ? null : failed ? (
        <div className="text-muted-foreground">Git 상태를 불러오지 못했습니다</div>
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

export const BoardNoteCard = memo(function BoardNoteCard({
  noteKey,
  note,
  geometry,
  zoom,
  highlighted,
  onCommitCard,
  onStartLink
}: {
  noteKey: string
  note: BoardNote
  geometry: BoardCardGeometry
  zoom: number
  highlighted: boolean
  onCommitCard: (key: string, geometry: BoardCardGeometry, change: BoardCardChange) => void
  onStartLink?: (key: string, event: React.PointerEvent) => void
}): React.JSX.Element {
  const updateNote = useDuduAdeStore((s) => s.updateNote)
  const removeCard = useDuduAdeStore((s) => s.removeCard)
  const [reloadKey, setReloadKey] = useState(0)
  const { label, icon: Icon } = KIND_META[note.kind]
  const update = (patch: Partial<BoardNote>): void => updateNote(noteKey, patch)
  const stickyColor = note.color ?? STICKY_COLORS[0]

  let body: React.JSX.Element
  if (note.kind === 'sticky') {
    body = (
      <DraftTextarea
        value={note.text ?? ''}
        onSave={(text) => update({ text })}
        placeholder="메모를 입력하세요"
        className="text-sm text-neutral-900"
        style={{ background: stickyColor }}
      />
    )
  } else if (note.kind === 'text') {
    body = (
      <DraftTextarea
        value={note.text ?? ''}
        onSave={(text) => update({ text })}
        placeholder="텍스트"
        className="text-lg font-medium"
      />
    )
  } else if (note.kind === 'checklist') {
    body = <Checklist items={note.items ?? []} onChange={(items) => update({ items })} />
  } else if (note.kind === 'kanban') {
    body = (
      <Kanban
        items={note.items ?? []}
        columns={note.columns}
        onChange={(items) => update({ items })}
      />
    )
  } else if (note.kind === 'web') {
    body = <WebTile url={note.url ?? ''} onUrl={(url) => update({ url })} reloadKey={reloadKey} />
  } else if (note.kind === 'artifact') {
    body = <BoardArtifactBody note={note} />
  } else if (note.kind === 'markdown') {
    body = <BoardMarkdownBody filePath={note.filePath ?? ''} />
  } else if (note.kind === 'code') {
    body = <CodeFileBody filePath={note.filePath ?? ''} />
  } else if (note.kind === 'image') {
    body = <ImageBody filePath={note.filePath ?? ''} onFile={(filePath) => update({ filePath })} />
  } else if (note.kind === 'decisions') {
    body = <DecisionsBody />
  } else if (note.kind === 'tools') {
    body = <ToolsBody repoPath={note.repoPath} onRepo={(repoPath) => update({ repoPath })} />
  } else if (note.kind === 'shared') {
    body = (
      <SharedInstructionsBody
        repoPath={note.repoPath}
        onRepo={(repoPath) => update({ repoPath })}
      />
    )
  } else if (note.kind === 'gitgraph') {
    body = <GitGraphBody repoPath={note.repoPath} onRepo={(repoPath) => update({ repoPath })} />
  } else {
    body = (
      <GitStatusBody
        worktreeId={note.worktreeId}
        onWorktree={(worktreeId) => update({ worktreeId })}
      />
    )
  }

  return (
    <BoardCardFrame
      overlay
      geometry={geometry}
      zoom={zoom}
      highlighted={highlighted}
      onCommit={(next, change) => onCommitCard(noteKey, next, change)}
      onRemove={() => removeCard(noteKey)}
      onStartLink={onStartLink ? (event) => onStartLink(noteKey, event) : undefined}
      icon={<Icon className="size-3.5 shrink-0 text-muted-foreground" />}
      title={
        note.kind === 'web' && note.url
          ? note.url.replace(/^https?:\/\//, '')
          : note.kind === 'markdown'
            ? (note.filePath?.split('/').pop() ?? label)
            : (note.title ?? label)
      }
      actions={
        note.kind === 'sticky' ? (
          <div className="mr-1 flex items-center gap-0.5">
            {STICKY_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                aria-label="메모 색"
                className={cn(
                  'size-3 rounded-full border border-black/10',
                  color === stickyColor && 'ring-1 ring-foreground'
                )}
                style={{ background: color }}
                onClick={() => update({ color })}
              />
            ))}
          </div>
        ) : note.kind === 'web' && note.url ? (
          <>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="새로 고침"
              title="새로 고침"
              onClick={() => setReloadKey((key) => key + 1)}
            >
              <RotateCw />
            </Button>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={DUDU_ADE_COPY.open}
              title={DUDU_ADE_COPY.open}
              onClick={() => void window.api.shell.openUrl(note.url ?? '')}
            >
              <ExternalLink />
            </Button>
          </>
        ) : null
      }
    >
      {body}
    </BoardCardFrame>
  )
})
