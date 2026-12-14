import { useEffect, useRef, useState } from 'react'
import { AppWindow, ArrowLeft, ArrowRight, ExternalLink, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { isImeOwnedKeyboardEvent } from '@/lib/ime-composition-keyboard-event'
import { cn } from '@/lib/utils'
import { newBoardId, type BoardNoteItem } from './board-layout-state'
import { figmaEmbedUrl } from './figma-embed'
import { needsAppBrowser, openInAppBrowser, openInChrome } from './web-tile-open'

const KANBAN_COLUMNS = ['할 일', '진행 중', '완료']

/* Note card bodies: checklist, kanban and web page; split from BoardNoteCard to keep files small. */
function ItemInput({
  onAdd,
  placeholder
}: {
  onAdd: (text: string) => void
  placeholder: string
}): React.JSX.Element {
  const [text, setText] = useState('')
  const input = useRef<HTMLInputElement>(null)
  // An empty + click puts the cursor in the box instead of doing nothing.
  const submit = (): void => {
    if (text.trim()) {
      onAdd(text.trim())
      setText('')
    } else {
      input.current?.focus()
    }
  }
  return (
    <div className="flex items-center gap-1">
      <input
        ref={input}
        className="h-6 min-w-0 flex-1 rounded border border-border bg-background px-1.5 text-xs outline-none"
        value={text}
        placeholder={placeholder}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => event.key === 'Enter' && !isImeOwnedKeyboardEvent(event) && submit()}
      />
      <Button variant="ghost" size="icon-xs" aria-label="추가" onClick={submit}>
        <Plus />
      </Button>
    </div>
  )
}

export function Checklist({
  items,
  onChange
}: {
  items: BoardNoteItem[]
  onChange: (items: BoardNoteItem[]) => void
}): React.JSX.Element {
  const done = items.filter((item) => item.done).length
  return (
    <div className="flex h-full flex-col gap-1.5 overflow-auto scrollbar-sleek p-2.5 text-xs">
      <div className="text-3xs text-muted-foreground">{`완료 ${done} / ${items.length}`}</div>
      {items.map((item) => (
        <label key={item.id} className="group flex items-center gap-2">
          <input
            type="checkbox"
            checked={item.done === true}
            onChange={() =>
              onChange(
                items.map((entry) =>
                  entry.id === item.id ? { ...entry, done: !entry.done } : entry
                )
              )
            }
          />
          <span className={cn('flex-1', item.done && 'text-muted-foreground line-through')}>
            {item.text}
          </span>
          <button
            type="button"
            className="opacity-0 group-hover:opacity-100"
            aria-label="삭제"
            onClick={() => onChange(items.filter((entry) => entry.id !== item.id))}
          >
            <Trash2 className="size-3 text-muted-foreground" />
          </button>
        </label>
      ))}
      <ItemInput
        placeholder="항목 추가"
        onAdd={(text) => onChange([...items, { id: newBoardId(), text }])}
      />
    </div>
  )
}

export function Kanban({
  items,
  onChange,
  columns = KANBAN_COLUMNS
}: {
  items: BoardNoteItem[]
  onChange: (items: BoardNoteItem[]) => void
  columns?: string[]
}): React.JSX.Element {
  const place = (id: string, column: number): void =>
    onChange(
      items.map((item) =>
        item.id === id
          ? { ...item, column: Math.min(columns.length - 1, Math.max(0, column)) }
          : item
      )
    )
  const move = (id: string, delta: number): void =>
    place(id, (items.find((item) => item.id === id)?.column ?? 0) + delta)
  const [over, setOver] = useState<number | null>(null)
  return (
    <div
      className="grid h-full gap-2 overflow-auto scrollbar-sleek p-2 text-xs"
      style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}
    >
      {columns.map((title, column) => (
        <div
          key={title}
          className={cn(
            'flex min-w-0 flex-col gap-1.5 rounded-md bg-muted/50 p-1.5',
            over === column && 'ring-1 ring-primary/60'
          )}
          onDragOver={(event) => {
            event.preventDefault()
            setOver(column)
          }}
          onDragLeave={() => setOver(null)}
          onDrop={(event) => {
            event.preventDefault()
            setOver(null)
            const id = event.dataTransfer.getData('text/x-kanban-card')
            if (id) {
              place(id, column)
            }
          }}
        >
          <div className="text-2xs font-medium text-muted-foreground">
            {`${title} ${items.filter((item) => (item.column ?? 0) === column).length}`}
          </div>
          {items
            .filter((item) => (item.column ?? 0) === column)
            .map((item) => (
              <div
                key={item.id}
                draggable
                onDragStart={(event) => event.dataTransfer.setData('text/x-kanban-card', item.id)}
                onPointerDown={(event) => event.stopPropagation()}
                className="group cursor-grab rounded border border-border bg-card p-1.5 active:cursor-grabbing"
              >
                <div className="break-words">{item.text}</div>
                <div className="mt-1 flex justify-end opacity-40 group-hover:opacity-100">
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label="왼쪽으로"
                    disabled={column === 0}
                    onClick={() => move(item.id, -1)}
                  >
                    <ArrowLeft />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label="오른쪽으로"
                    disabled={column === columns.length - 1}
                    onClick={() => move(item.id, 1)}
                  >
                    <ArrowRight />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label="삭제"
                    onClick={() => onChange(items.filter((entry) => entry.id !== item.id))}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </div>
            ))}
          <ItemInput
            placeholder="카드 적고 Enter"
            onAdd={(text) => onChange([...items, { id: newBoardId(), text, column }])}
          />
          {items.length === 0 && column === 0 ? (
            <p className="text-2xs leading-relaxed text-muted-foreground">
              할 일을 카드로 적고, 끌어서 다음 단계로 옮깁니다. 카드 위 화살표로도 옮길 수 있습니다.
            </p>
          ) : null}
        </div>
      ))}
    </div>
  )
}

/** Local page preview (localhost dev servers). Sandboxed: no top-level navigation or popups. */
export function WebTile({
  url,
  onUrl,
  reloadKey
}: {
  url: string
  onUrl: (url: string) => void
  reloadKey: number
}): React.JSX.Element {
  const [draft, setDraft] = useState(url)
  useEffect(() => setDraft(url), [url])
  const normalized = (value: string): string =>
    /^https?:\/\//.test(value) ? value : `http://${value}`
  return (
    <div className="flex h-full flex-col">
      <input
        className="h-7 shrink-0 border-b border-border bg-background px-2 font-mono text-2xs outline-none"
        value={draft}
        placeholder="localhost:3000 또는 Figma 주소"
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) =>
          event.key === 'Enter' &&
          !isImeOwnedKeyboardEvent(event) &&
          draft.trim() &&
          onUrl(normalized(draft.trim()))
        }
      />
      {url && (
        <div className="flex shrink-0 items-center gap-1 border-b border-border px-1.5 py-0.5 text-2xs text-muted-foreground">
          <span className="min-w-0 flex-1 truncate">
            {needsAppBrowser(url)
              ? '로그인이 필요한 사이트라 카드 안에서는 열리지 않습니다'
              : '로그인이 안 되면 앱 브라우저로 여세요'}
          </span>
          <button
            type="button"
            onClick={() => !openInAppBrowser(url) && openInChrome(url)}
            className="flex shrink-0 items-center gap-0.5 rounded px-1 hover:bg-muted hover:text-foreground"
            title="Orca 내장 브라우저 탭에서 엽니다. 로그인이 유지됩니다"
          >
            <AppWindow className="size-3" />앱 브라우저로
          </button>
          <button
            type="button"
            onClick={() => openInChrome(url)}
            className="flex shrink-0 items-center gap-0.5 rounded px-1 hover:bg-muted hover:text-foreground"
            title="기본 브라우저(Chrome 등)에서 엽니다"
          >
            <ExternalLink className="size-3" />
            Chrome
          </button>
        </div>
      )}
      {url && needsAppBrowser(url) ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 text-center text-xs text-muted-foreground">
          <span>
            Google, Notion 같은 로그인 사이트는 보안 정책 때문에 카드 안에서 로그인할 수 없습니다.
          </span>
          <Button size="xs" onClick={() => !openInAppBrowser(url) && openInChrome(url)}>
            <AppWindow />앱 브라우저로 열기
          </Button>
        </div>
      ) : url ? (
        <iframe
          key={`${url}#${reloadKey}`}
          title={url}
          src={figmaEmbedUrl(url) ?? url}
          sandbox="allow-scripts allow-forms allow-same-origin"
          className="min-h-0 flex-1 border-0 bg-white"
        />
      ) : (
        <div className="flex flex-1 items-center justify-center px-4 text-center text-xs text-muted-foreground">
          주소를 입력하고 Enter 를 누르면 페이지가 표시됩니다.
        </div>
      )}
    </div>
  )
}
