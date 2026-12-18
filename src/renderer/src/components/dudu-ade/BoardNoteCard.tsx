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
  Image as ImageIcon,
  Workflow
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { BoardCardGeometry, BoardNote } from './board-layout-state'
import { BoardCardFrame } from './BoardCardFrame'
import { Checklist, Kanban, WebTile } from './BoardNoteBodies'
import { BoardArtifactBody } from './BoardArtifactBody'
import { CodeFileBody } from './CodeFileBody'
import { GitGraphBody } from './GitGraphBody'
import { SharedInstructionsBody } from './SharedInstructionsBody'
import { DecisionsBody } from './DecisionsBody'
import { ToolsBody } from './ToolsBody'
import { ImageBody } from './ImageBody'
import { RelayCardBody } from './RelayCardBody'
import { stopRelay } from './relay-actions'
import { GitStatusBody } from './GitStatusBody'
import { EditableCardTitle } from './EditableCardTitle'
import { BoardMarkdownBody } from './BoardMarkdownBody'
import type { BoardCardChange } from './use-board-card-drag'
import { DUDU_ADE_COPY } from './dudu-ade-copy'
import { useDuduAdeStore } from './dudu-ade-store'

const STICKY_COLORS = ['#FFF4B8', '#FFD9E1', '#D7F5E3', '#DCE8FF', '#EDE3FF']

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
  image: { label: '이미지', icon: ImageIcon },
  relay: { label: '릴레이', icon: Workflow }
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
  } else if (note.kind === 'relay') {
    body = <RelayCardBody />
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
        branch={note.branch}
        onWorktree={(worktreeId) => update({ worktreeId })}
        onBranch={(branch) => update({ branch })}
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
      onRemove={() => {
        // Removing the relay card ends the relay; terminals and their links stay.
        if (note.kind === 'relay') {
          stopRelay()
        }
        removeCard(noteKey)
      }}
      onStartLink={onStartLink ? (event) => onStartLink(noteKey, event) : undefined}
      icon={<Icon className="size-3.5 shrink-0 text-muted-foreground" />}
      title={
        note.kind === 'web' && note.url ? (
          note.url.replace(/^https?:\/\//, '')
        ) : note.kind === 'markdown' ? (
          (note.filePath?.split('/').pop() ?? label)
        ) : (
          <EditableCardTitle
            value={note.title}
            fallback={label}
            onSave={(title) => update({ title })}
          />
        )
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
