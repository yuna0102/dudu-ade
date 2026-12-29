import { Pencil } from 'lucide-react'
import { DUDU_ADE_COPY } from './dudu-ade-copy'

/** The pencil right of a title; a press never drags or opens the card under it. */
export function RenameTitleButton({ onRename }: { onRename: () => void }): React.JSX.Element {
  return (
    <button
      type="button"
      aria-label={DUDU_ADE_COPY.renameTitle}
      title={DUDU_ADE_COPY.renameTitle}
      className="flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground"
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation()
        onRename()
      }}
    >
      <Pencil className="size-3" />
    </button>
  )
}
