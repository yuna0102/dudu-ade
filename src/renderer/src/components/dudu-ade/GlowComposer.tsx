import { useEffect, useRef, useState } from 'react'
import { ArrowUp, FileText, Link, Paperclip, X } from 'lucide-react'
import { isImeOwnedKeyboardEvent } from '@/lib/ime-composition-keyboard-event'
import { cn } from '@/lib/utils'
import { linksIn, type Attachments } from './use-attachments'

/** The one place to ask or give work: Brain's question bar, the Cmd+N bar and Voice share it. */
export function GlowComposer({
  value,
  onChange,
  onSubmit,
  label,
  placeholder,
  busy = false,
  large = false,
  autoFocus = false,
  leading,
  attachments
}: {
  value: string
  onChange: (value: string) => void
  onSubmit: (value: string) => void
  label: string
  placeholder: string
  busy?: boolean
  large?: boolean
  autoFocus?: boolean
  leading?: React.ReactNode
  /** With it, files and links can be added: picked, dropped or pasted. */
  attachments?: Attachments
}): React.JSX.Element {
  const field = useRef<HTMLTextAreaElement>(null)
  const [over, setOver] = useState(false)
  useEffect(() => {
    if (autoFocus) {
      field.current?.focus()
    }
  }, [autoFocus])
  useEffect(() => {
    const element = field.current
    if (element) {
      element.style.height = 'auto'
      element.style.height = `${Math.min(140, element.scrollHeight)}px`
    }
  }, [value])
  const submit = (): void => {
    if (value.trim() && !busy) {
      onSubmit(value.trim())
    }
  }
  /** Paths and links of what is dropped or pasted; empty leaves it to the text field. */
  const takeFrom = (data: DataTransfer): string[] => {
    const paths = [...data.files]
      .map((file) => window.api.fs.getPathForFile?.(file) ?? '')
      .filter(Boolean)
    return paths.length > 0
      ? paths
      : linksIn(data.getData('text/uri-list') || data.getData('text/plain'))
  }
  const attach = (event: React.SyntheticEvent, data: DataTransfer): void => {
    const found = attachments ? takeFrom(data) : []
    if (found.length > 0) {
      event.preventDefault()
      attachments?.add(found)
    }
  }
  const pick = async (): Promise<void> => {
    attachments?.add(await window.api.shell.pickAttachments())
    field.current?.focus()
  }
  const form = (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
      onDragOver={(event) => {
        const { types } = event.dataTransfer
        if (attachments && (types.includes('Files') || types.includes('text/uri-list'))) {
          event.preventDefault()
          event.dataTransfer.dropEffect = 'copy'
          setOver(true)
        }
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        setOver(false)
        attach(event, event.dataTransfer)
      }}
      className={cn(
        'dudu-glow-composer flex items-end gap-2 rounded-[26px] py-1.5 pr-2',
        attachments ? 'pl-2' : 'pl-5',
        large && 'py-2.5 pr-3',
        over && 'ring-2 ring-ring'
      )}
    >
      {leading}
      {attachments ? (
        <button
          type="button"
          data-guide="attach"
          aria-label="파일 첨부"
          title="파일 첨부. 파일을 끌어다 놓거나 링크를 붙여 넣어도 됩니다"
          onClick={() => void pick()}
          className="grid size-10 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <Paperclip className="size-5" />
        </button>
      ) : null}
      <textarea
        ref={field}
        rows={1}
        value={value}
        aria-label={label}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        onPaste={(event) => attach(event, event.clipboardData)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey && !isImeOwnedKeyboardEvent(event)) {
            event.preventDefault()
            submit()
          }
        }}
        className={cn(
          'min-h-10 min-w-0 flex-1 resize-none bg-transparent py-2 leading-6 outline-none placeholder:text-muted-foreground',
          large ? 'text-lg' : 'text-base'
        )}
      />
      <button
        type="submit"
        disabled={!value.trim() || busy}
        aria-label="보내기"
        title="보내기"
        className="grid size-10 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground hover:bg-primary/85 disabled:opacity-40"
      >
        <ArrowUp className={cn('size-5', busy && 'animate-pulse')} />
      </button>
    </form>
  )
  if (!attachments || attachments.files.length === 0) {
    return form
  }
  return (
    <div className="flex flex-col gap-2">
      <ul aria-label="첨부한 자료" className="flex flex-wrap gap-1.5">
        {attachments.files.map(({ path, name }) => (
          <li
            key={path}
            title={path}
            className="flex max-w-60 items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-xs"
          >
            {path.startsWith('/') ? (
              <FileText className="size-3.5 shrink-0" />
            ) : (
              <Link className="size-3.5 shrink-0" />
            )}
            <span className="truncate">{name}</span>
            <button
              type="button"
              aria-label={`${name} 빼기`}
              title="빼기"
              onClick={() => attachments.remove(path)}
            >
              <X className="size-3" />
            </button>
          </li>
        ))}
      </ul>
      {form}
    </div>
  )
}
