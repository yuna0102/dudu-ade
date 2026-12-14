import { Bell } from 'lucide-react'
import { cn } from '@/lib/utils'
import { DecisionList } from './DecisionList'
import { useInboxItems } from './use-inbox-items'

/** Card: windows waiting on the user, most urgent first, like notifications; a row jumps to its window. */
export function DecisionsBody(): React.JSX.Element {
  const items = useInboxItems()
  const urgent = items.filter((item) => item.level === 'high').length

  return (
    <div className="flex h-full min-h-0 flex-col text-xs">
      <div className="flex shrink-0 items-center gap-2 border-b border-border px-2 py-1.5">
        <Bell className={cn('size-3.5', urgent > 0 ? 'text-red-400' : 'text-muted-foreground')} />
        <span
          className={cn(
            'rounded-full px-1.5 text-2xs',
            urgent > 0 ? 'bg-red-400/20 text-red-300' : 'bg-muted'
          )}
        >
          {items.length}
        </span>
        <span className="text-2xs text-muted-foreground">급한 순서, 누르면 그 창으로 이동</span>
      </div>
      <DecisionList items={items} />
    </div>
  )
}
