import { Bell } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { DecisionList } from './DecisionList'
import { useInboxItems } from './use-inbox-items'
import { useState } from 'react'

/**
 * One inbox in the toolbar for everything that waits on the user: permission prompts, relay proposals, results
 * that did not show up, relations not applied yet, finished windows nobody opened. The badge shows how many.
 */
export function InboxButton(): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const items = useInboxItems()
  const urgent = items.some((item) => item.level === 'high')
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="xs"
          aria-label="받은편지함"
          title="나를 기다리는 일, 급한 순서"
        >
          <Bell className={cn('size-3.5', urgent && 'text-primary')} />
          {items.length > 0 && (
            <span
              className={cn(
                'rounded-full px-1.5 text-2xs',
                urgent ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
              )}
            >
              {items.length}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="flex max-h-[60vh] w-80 flex-col p-0 text-xs">
        <div className="border-b border-border px-2 py-1.5 font-medium">
          받은편지함{' '}
          <span className="text-2xs font-normal text-muted-foreground">
            급한 순서, 누르면 그 창으로 이동
          </span>
        </div>
        <DecisionList items={items} onPick={() => setOpen(false)} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
