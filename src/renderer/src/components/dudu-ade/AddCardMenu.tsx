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
      afterMenuCloses(() => store.setRelayFrom(''))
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
  return (
    <>
      {ADD_GROUPS.map((group) => (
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
