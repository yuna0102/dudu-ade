import type { RuntimeClientTarget } from '../../../../shared/runtime-client-target'
import type { BoardTerminal } from './board-terminal-listing'

/** Which Mac's terminals the board shows: a paired host's environment id, or null for this Mac. */
export type BoardHostId = string | null

export const BOARD_HOST_STORAGE_KEY = 'dudu-ade:board-host:v1'

export const isBoardHostId = (value: unknown): boolean => typeof value === 'string' && value !== ''

export function boardHostTarget(hostId: BoardHostId | undefined): RuntimeClientTarget {
  return hostId ? { kind: 'environment', environmentId: hostId } : { kind: 'local' }
}

/** The host that owns a card, whichever board is open by the time a command goes out. */
export const cardHostTarget = (terminal: Pick<BoardTerminal, 'hostId'>): RuntimeClientTarget =>
  boardHostTarget(terminal.hostId)
