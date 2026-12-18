import { useState } from 'react'
import { toast } from 'sonner'
import {
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger
} from '@/components/ui/dropdown-menu'
import type { BoardNote, BoardNoteKind } from './board-layout-state'
import { ADD_GROUPS, type AddAction, type AddItem } from './board-note-menu'
import { pickCodeCard } from './CodeFileBody'
import { useDuduAdeStore } from './dudu-ade-store'
import { pinTool } from './relay-edit'
import { addTeamCards } from './team-cards'
import { afterMenuCloses } from './after-menu'

/** The add menu's card groups as sub-menus; each item adds a card, starts a relay or puts a tool node into the relay. */
export function AddCardMenu({
  onAddNote,
  onPick
}: {
  onAddNote: (kind: BoardNoteKind, note?: Partial<BoardNote>) => string
  onPick: (kind: 'artifact' | 'markdown') => void
}): React.JSX.Element {
  const [query, setQuery] = useState('')
  const run = (action: AddAction): void => {
    const store = useDuduAdeStore.getState()
    if (action.type === 'note') {
      onAddNote(action.kind)
    } else if (action.type === 'artifact' || action.type === 'markdown') {
      afterMenuCloses(() => onPick(action.type as 'artifact' | 'markdown'))
    } else if (action.type === 'code') {
      void pickCodeCard(onAddNote)
    } else if (action.type === 'team') {
      addTeamCards()
    } else if (action.type === 'relay') {
      // One relay per board, shown as a card; a new relay first opens the setup dialog.
      const hasCard = Object.values(store.board.notes).some((note) => note.kind === 'relay')
      if (!hasCard) {
        onAddNote('relay')
      }
      if (!store.board.relay) {
        afterMenuCloses(() => store.setRelayFrom(''))
      } else if (hasCard) {
        toast('이 보드에는 릴레이 카드가 이미 있습니다')
      }
    } else if (store.board.relay) {
      pinTool(action.tool)
      toast('릴레이 흐름에 툴 노드를 넣었습니다. 담당 노드의 오른쪽 점을 끌어 이어 주세요')
    } else {
      afterMenuCloses(() => store.setRelayFrom(''))
      toast(
        '툴 노드는 릴레이 흐름 안에 들어갑니다. 릴레이를 시작한 뒤 흐름의 "+ 툴 노드"로 넣어 주세요'
      )
    }
  }
  const item = ({ label, icon: Icon, action }: AddItem): React.JSX.Element => (
    <DropdownMenuItem key={label} onSelect={() => run(action)}>
      <Icon />
      {label}
    </DropdownMenuItem>
  )
  const all = ADD_GROUPS.flatMap((group) => [...group.items, ...(group.sub?.items ?? [])])
  const found = query.trim()
    ? all.filter((entry) => entry.label.toLowerCase().includes(query.trim().toLowerCase()))
    : null
  return (
    <>
      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        // The menu's type-to-select would steal the letters typed here.
        onKeyDown={(event) => event.key !== 'Escape' && event.stopPropagation()}
        placeholder="카드 찾기 (예: 칸반, 이미지, git)"
        aria-label="카드 찾기"
        className="mx-1 mb-1 h-7 w-[calc(100%-8px)] rounded-md border border-border bg-transparent px-2 text-xs outline-none focus:border-ring"
      />
      {found &&
        (found.length > 0 ? (
          found.map(item)
        ) : (
          <div className="px-2 py-1.5 text-xs text-muted-foreground">맞는 카드가 없습니다</div>
        ))}
      {!found &&
        ADD_GROUPS.map((group) => (
          <DropdownMenuSub key={group.label}>
            <DropdownMenuSubTrigger>
              <group.icon />
              {group.label}
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-72">
              {group.items.map(item)}
              {group.sub && (
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>
                    <group.sub.icon />
                    {group.sub.label}
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="w-56">
                    {group.sub.items.map(item)}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              )}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        ))}
    </>
  )
}
