import type { BoardLayout } from './board-layout-state'

/** Puts the user's name on a card and remembers the role it replaces; no title gives the role name back. */
export function withCardName(
  board: BoardLayout,
  key: string,
  title: string | undefined
): BoardLayout {
  if (!(key in board.cards)) {
    return board
  }
  const { [key]: name, ...names } = board.names ?? {}
  const { [key]: savedRole, ...roles } = board.roles ?? {}
  const role = savedRole ?? name
  if (title) {
    return {
      ...board,
      names: { ...names, [key]: title },
      roles: { ...roles, [key]: role ?? title }
    }
  }
  return { ...board, names: savedRole ? { ...names, [key]: savedRole } : names, roles }
}
