import { Pencil } from 'lucide-react'
import { translate } from '@/i18n/i18n'

/** The pencil right of a tab's title; shown like the close button, always on the active tab and on hover elsewhere. */
export function TabRenameButton({
  tabTitle,
  isActive,
  onRename
}: {
  tabTitle: string
  isActive: boolean
  onRename: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      className={`relative z-10 mr-1 flex items-center justify-center w-4 h-4 rounded-sm shrink-0 ${
        isActive
          ? 'text-muted-foreground hover:text-foreground hover:bg-muted focus-visible:text-foreground focus-visible:bg-muted'
          : 'text-transparent group-hover:text-muted-foreground hover:!text-foreground hover:!bg-muted focus-visible:!text-foreground focus-visible:!bg-muted'
      }`}
      aria-label={translate(
        'auto.components.tab.bar.SortableTab.ab19f603eb',
        'Rename tab {{value0}}',
        { value0: tabTitle }
      )}
      onPointerDown={(e) => {
        if (e.button === 0) {
          e.stopPropagation()
        }
      }}
      onDoubleClick={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation()
        onRename()
      }}
    >
      <Pencil className="w-3 h-3" />
    </button>
  )
}
