import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import type { BrainTree } from './brain-folders'
import { useBrainStore } from './brain-store'
import { collectedAssetId, useDuduAdeStore } from './dudu-ade-store'
import { NO_SOURCE } from './use-brain-import'

const FIELD =
  'w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-ring'

/** Writes a note as a markdown file in the results folder and files it in the chosen Brain folder. */
export function BrainNoteDialog({
  open,
  tree,
  folderId,
  onClose,
  onSaved
}: {
  open: boolean
  tree: BrainTree
  folderId: string | null
  onClose: () => void
  onSaved: (assetId: string) => void
}): React.JSX.Element {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [folder, setFolder] = useState<string | null>(null)
  const [newFolder, setNewFolder] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const folders = tree.folders.filter((entry) => entry.id !== 'loose')
  const chosen = folder ?? folderId ?? folders[0]?.id ?? ''
  const save = async (): Promise<void> => {
    const { shell } = window.api
    setSaving(true)
    const path = await shell.duduAdeCreateMarkdown?.(title.trim()).catch(() => null)
    const made = path ? await shell.duduAdeReadMarkdown?.(path).catch(() => null) : null
    const written =
      path && made?.status === 'ok'
        ? await shell
            .duduAdeWriteMarkdown?.({
              path,
              content: `# ${title.trim()}\n\n${body.trim()}\n`,
              expectedMtime: made.mtime
            })
            .catch(() => null)
        : null
    setSaving(false)
    if (!path || written?.status !== 'ok') {
      toast.error('노트를 저장하지 못했습니다. 제목을 바꿔 다시 저장해 주세요')
      return
    }
    const id = collectedAssetId('markdown', path)
    useDuduAdeStore.getState().recordAssets(
      [
        {
          id,
          kind: 'markdown',
          location: path,
          source: {
            terminalTitle: '직접 쓴 노트',
            ...NO_SOURCE
          }
        }
      ],
      Date.now()
    )
    const brain = useBrainStore.getState()
    const place = newFolder?.trim() ? brain.addFolder(newFolder.trim(), null) : chosen
    if (place) {
      brain.placeAsset(id, place)
    }
    setTitle('')
    setBody('')
    setFolder(null)
    setNewFolder(null)
    onSaved(id)
  }
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>새 노트</DialogTitle>
          <DialogDescription>저장하면 고른 주제에 점으로 놓입니다</DialogDescription>
        </DialogHeader>
        <label className="flex flex-col gap-1.5 text-xs font-medium">
          제목
          <input
            autoFocus
            className={FIELD}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
        <div className="flex flex-col gap-1.5 text-xs font-medium">
          <span id="brain-note-folder">주제</span>
          <div className="flex gap-2">
            {newFolder === null ? (
              <select
                aria-labelledby="brain-note-folder"
                className={FIELD}
                value={chosen}
                onChange={(event) => setFolder(event.target.value)}
              >
                {folders
                  .filter((entry) => !entry.parentId)
                  .flatMap((top) => [top, ...folders.filter((sub) => sub.parentId === top.id)])
                  .map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.parentId ? `\u00a0\u00a0\u00a0${entry.name}` : entry.name}
                    </option>
                  ))}
              </select>
            ) : (
              <input
                aria-labelledby="brain-note-folder"
                placeholder="새 주제 이름"
                className={FIELD}
                value={newFolder}
                onChange={(event) => setNewFolder(event.target.value)}
              />
            )}
            <Button
              variant="outline"
              className="h-auto"
              onClick={() => setNewFolder(newFolder === null ? '' : null)}
            >
              {newFolder === null ? '새 주제' : '주제 고르기'}
            </Button>
          </div>
        </div>
        <label className="flex flex-col gap-1.5 text-xs font-medium">
          내용
          <textarea
            rows={9}
            className={`${FIELD} resize-y leading-relaxed`}
            value={body}
            onChange={(event) => setBody(event.target.value)}
          />
        </label>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            취소
          </Button>
          <Button disabled={!title.trim() || saving} onClick={() => void save()}>
            저장
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
