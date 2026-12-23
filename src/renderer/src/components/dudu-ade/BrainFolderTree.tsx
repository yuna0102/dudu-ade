import { useState } from 'react'
import {
  ChevronRight,
  ChevronsDownUp,
  Sparkles,
  FolderPlus,
  MoreHorizontal,
  Pencil,
  Search,
  SquarePen,
  Trash2
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { isImeOwnedKeyboardEvent } from '@/lib/ime-composition-keyboard-event'
import { cn } from '@/lib/utils'
import { afterMenuCloses } from './after-menu'
import { LOOSE_FOLDER, type BrainFolder, type BrainTree } from './brain-folders'
import { useBrainStore } from './brain-store'

/** A file as a row of the list; `badge` is its ending when it is no note. */
export type TreeFile = { id: string; name: string; badge: string | null }

const MAX_FOUND = 80

type Editing = { id: string } | { under: string | null }

function NameField({
  initial,
  onDone
}: {
  initial: string
  onDone: (name: string) => void
}): React.JSX.Element {
  const [name, setName] = useState(initial)
  return (
    <input
      autoFocus
      value={name}
      aria-label="주제 이름"
      placeholder="주제 이름"
      onFocus={(event) => event.target.select()}
      onChange={(event) => setName(event.target.value)}
      onBlur={() => onDone(name.trim())}
      onKeyDown={(event) => {
        event.stopPropagation()
        if (event.key === 'Escape') {
          onDone('')
        } else if (event.key === 'Enter' && !isImeOwnedKeyboardEvent(event)) {
          event.currentTarget.blur()
        }
      }}
      className="h-8 w-full rounded-md border border-ring bg-background px-2 text-xs outline-none"
    />
  )
}

/** Topics and sub-topics of the Brain: pick one to look at it, add, rename or remove them. */
export function BrainFolderTree({
  tree,
  total,
  selected,
  onSelect,
  busy,
  onSortAgain,
  files,
  openFile,
  onFile,
  onNote
}: {
  tree: BrainTree
  total: number
  selected: string | null
  onSelect: (id: string | null) => void
  busy: boolean
  onSortAgain: () => void
  files: ReadonlyMap<string, readonly TreeFile[]>
  openFile: string | null
  onFile: (id: string) => void
  onNote: () => void
}): React.JSX.Element {
  const [editing, setEditing] = useState<Editing | null>(null)
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set())
  const [query, setQuery] = useState('')
  const wanted = query.trim().toLowerCase()
  const fileRow = (file: TreeFile): React.JSX.Element => (
    <li key={file.id}>
      <button
        type="button"
        title={file.name}
        aria-current={openFile === file.id ? 'true' : undefined}
        onClick={() => onFile(file.id)}
        className={cn(
          'flex h-7 w-full min-w-0 items-center gap-2 rounded-md px-2 text-left text-[13px]',
          openFile === file.id
            ? 'bg-foreground/12 text-foreground'
            : 'text-muted-foreground hover:bg-foreground/8 hover:text-foreground'
        )}
      >
        <span className="min-w-0 flex-1 truncate">{file.name}</span>
        {file.badge ? (
          <span className="shrink-0 rounded bg-foreground/10 px-1 text-[10px] text-muted-foreground uppercase">
            {file.badge}
          </span>
        ) : null}
      </button>
    </li>
  )
  const { addFolder, renameFolder, removeFolder, restoreEdits } = useBrainStore.getState()
  const finish = (name: string): void => {
    const target = editing
    setEditing(null)
    if (!name || !target) {
      return
    }
    if ('id' in target) {
      renameFolder(target.id, name)
    } else {
      onSelect(addFolder(name, target.under))
    }
  }
  const remove = (folder: BrainFolder): void => {
    const before = useBrainStore.getState().edits
    const count = tree.counts.get(folder.id) ?? 0
    removeFolder(folder.id)
    if (selected === folder.id) {
      onSelect(null)
    }
    toast(`"${folder.name}" 주제를 삭제했습니다. 자료 ${count}개는 지우지 않았습니다`, {
      action: { label: '되돌리기', onClick: () => restoreEdits(before) }
    })
  }
  const row = (folder: BrainFolder): React.JSX.Element => {
    const subs = tree.folders.filter((entry) => entry.parentId === folder.id)
    const opened = open.has(folder.id)
    const own = files.get(folder.id) ?? []
    const isEditing = editing && 'id' in editing && editing.id === folder.id
    return (
      <li key={folder.id}>
        {isEditing ? (
          <NameField initial={folder.name} onDone={finish} />
        ) : (
          <div className="group relative">
            <button
              type="button"
              aria-expanded={opened}
              aria-current={selected === folder.id ? 'true' : undefined}
              onClick={() => {
                const next = new Set(open)
                if (opened) {
                  next.delete(folder.id)
                } else {
                  next.add(folder.id)
                }
                setOpen(next)
                onSelect(opened ? null : folder.id)
              }}
              className="flex h-7 w-full min-w-0 items-center gap-1 rounded-md pr-8 pl-1 text-left text-[13px] text-foreground/85 hover:bg-foreground/8 hover:text-foreground"
            >
              <ChevronRight
                className={cn(
                  'size-3.5 shrink-0 text-muted-foreground transition-transform',
                  opened && 'rotate-90'
                )}
              />
              <span className="min-w-0 flex-1 truncate">{folder.name}</span>
              <span className="shrink-0 text-2xs text-muted-foreground tabular-nums group-hover:invisible">
                {tree.counts.get(folder.id) ?? 0}
              </span>
            </button>
            {folder.id === LOOSE_FOLDER ? null : (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label={`${folder.name} 주제 메뉴`}
                    title="주제 메뉴"
                    className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100"
                  >
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  {folder.parentId ? null : (
                    <DropdownMenuItem
                      onSelect={() =>
                        afterMenuCloses(() => {
                          setOpen(new Set([...open, folder.id]))
                          setEditing({ under: folder.id })
                        })
                      }
                    >
                      <FolderPlus />
                      하위 주제 추가
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem
                    onSelect={() => afterMenuCloses(() => setEditing({ id: folder.id }))}
                  >
                    <Pencil />
                    이름 바꾸기
                  </DropdownMenuItem>
                  <DropdownMenuItem variant="destructive" onSelect={() => remove(folder)}>
                    <Trash2 />
                    주제 삭제
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        )}
        {opened && subs.length + own.length > 0 ? (
          <ul className="ml-2.5 border-l border-border pl-1.5">
            {subs.map(row)}
            {own.map(fileRow)}
          </ul>
        ) : null}
        {editing && 'under' in editing && editing.under === folder.id ? (
          <div className="py-0.5 pl-6">
            <NameField initial="" onDone={finish} />
          </div>
        ) : null}
      </li>
    )
  }
  return (
    <nav aria-label="Brain 주제" className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-1 pb-1 pl-2">
        <span className="flex-1 truncate text-xs font-semibold">자료 {total}개</span>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="새 노트"
          title="새 노트"
          onClick={onNote}
        >
          <SquarePen />
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="내용을 다시 읽고 주제 새로 정리"
          title="내용을 다시 읽고 주제 새로 정리. 직접 만든 주제와 옮긴 자료는 그대로 둡니다"
          disabled={busy}
          onClick={onSortAgain}
        >
          <Sparkles />
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="새 주제"
          title="새 주제"
          onClick={() => setEditing({ under: null })}
        >
          <FolderPlus />
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="모두 접기"
          title="모두 접기"
          onClick={() => {
            setOpen(new Set())
            onSelect(null)
          }}
        >
          <ChevronsDownUp />
        </Button>
      </div>
      <label className="relative mb-2 block shrink-0">
        <Search className="absolute top-2 left-2 size-3.5 text-muted-foreground" />
        <input
          type="search"
          value={query}
          aria-label="자료 이름으로 찾기"
          placeholder="찾기"
          onChange={(event) => setQuery(event.target.value)}
          className="h-7.5 w-full rounded-md border border-border bg-background pr-2 pl-7 text-[13px] outline-none focus:border-ring"
        />
      </label>
      <ul className="min-h-0 flex-1 overflow-y-auto scrollbar-sleek">
        {wanted
          ? [...files.values()]
              .flat()
              .filter((file) => file.name.toLowerCase().includes(wanted))
              .slice(0, MAX_FOUND)
              .map(fileRow)
          : null}
        {wanted ? null : tree.folders.filter((folder) => !folder.parentId).map(row)}
        {editing && 'under' in editing && editing.under === null ? (
          <li className="py-0.5">
            <NameField initial="" onDone={finish} />
          </li>
        ) : null}
      </ul>
    </nav>
  )
}
