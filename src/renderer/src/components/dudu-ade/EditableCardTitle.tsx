import { useState } from 'react'
import { isImeOwnedKeyboardEvent } from '@/lib/ime-composition-keyboard-event'

/** A card title that turns into a text field on double-click; Enter or leaving saves, Escape cancels, empty resets. */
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
      <span
        onDoubleClick={() => setEditing(true)}
        title="두 번 눌러 제목 바꾸기"
        className="truncate"
      >
        {value || fallback}
      </span>
    )
  }
  const save = (text: string): void => {
    setEditing(false)
    const next = text.trim() || undefined
    if (next !== value) {
      onSave(next)
    }
  }
  return (
    <input
      autoFocus
      defaultValue={value ?? ''}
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
