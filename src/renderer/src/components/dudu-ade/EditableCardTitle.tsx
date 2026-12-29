import { useState } from 'react'
import { isImeOwnedKeyboardEvent } from '@/lib/ime-composition-keyboard-event'
import { RenameTitleButton } from './RenameTitleButton'

/** A card title that turns into a text field from its pencil or a double-click; Enter or leaving saves, Escape cancels, empty resets. */
export function EditableCardTitle({
  value,
  fallback,
  onSave
}: {
  value: string | undefined
  fallback: string
  onSave: (title: string | undefined) => void
}): React.JSX.Element {
  const [editing, setEditing] = useState(false)
  if (!editing) {
    return (
      <span className="flex min-w-0 items-center gap-1">
        <span onDoubleClick={() => setEditing(true)} className="truncate">
          {value || fallback}
        </span>
        <RenameTitleButton onRename={() => setEditing(true)} />
      </span>
    )
  }
  const save = (text: string): void => {
    setEditing(false)
    const next = text.trim() || undefined
    if (next !== (value || fallback)) {
      onSave(next)
    }
  }
  return (
    <input
      autoFocus
      defaultValue={value || fallback}
      onFocus={(event) => event.currentTarget.select()}
      placeholder={fallback}
      aria-label="카드 제목"
      onPointerDown={(event) => event.stopPropagation()}
      onBlur={(event) => save(event.currentTarget.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && !isImeOwnedKeyboardEvent(event)) {
          save(event.currentTarget.value)
        } else if (event.key === 'Escape') {
          setEditing(false)
        }
      }}
      className="h-5 w-full min-w-0 rounded border border-border bg-background px-1 text-xs text-foreground outline-none"
    />
  )
}
