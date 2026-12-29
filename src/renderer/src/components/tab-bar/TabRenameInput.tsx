import type { KeyboardEventHandler, Ref } from 'react'
import { Input } from '@/components/ui/input'
import { translate } from '@/i18n/i18n'

/** The text field a tab's title turns into while it is renamed. */
export function TabRenameInput({
  ref,
  tabTitle,
  value,
  onValueChange,
  onCommit,
  onKeyDown
}: {
  ref: Ref<HTMLInputElement>
  tabTitle: string
  value: string
  onValueChange: (value: string) => void
  onCommit: () => void
  onKeyDown: KeyboardEventHandler<HTMLInputElement>
}): React.JSX.Element {
  return (
    <Input
      ref={ref}
      density="compact"
      data-tab-rename-input="true"
      value={value}
      aria-label={translate(
        'auto.components.tab.bar.SortableTab.ab19f603eb',
        'Rename tab {{value0}}',
        { value0: tabTitle }
      )}
      onChange={(event) => onValueChange(event.target.value)}
      onBlur={onCommit}
      onKeyDown={onKeyDown}
      // Why: stop bubbling so clicking inside the input doesn't activate the tab or start a dnd-kit drag.
      onPointerDown={(event) => event.stopPropagation()}
      onMouseDown={(event) => {
        // Why: stopPropagation avoids outer tab activation/drag; preventDefault on middle-click blocks Linux X11 paste.
        event.stopPropagation()
        if (event.button === 1) {
          event.preventDefault()
        }
      }}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onAuxClick={(event) => event.stopPropagation()}
      className="mr-1 min-w-0 flex-1"
      spellCheck={false}
    />
  )
}
