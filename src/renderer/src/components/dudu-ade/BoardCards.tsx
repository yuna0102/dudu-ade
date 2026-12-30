import { useMemo } from 'react'
import type { TerminalAgentModel } from '../../../../shared/dudu-ade-terminal-models'
import { BoardAssetCard } from './BoardAssetCard'
import { BoardAssetPanel } from './BoardAssetPanel'
import { panelAssets } from './board-asset-panels'
import { paneKeyOf } from './board-agent-labels'
import type { BoardCardGeometry, BoardLayout, BoardRect } from './board-layout-state'
import type { BoardTerminal } from './board-terminal-listing'
import { BoardNoteCard } from './BoardNoteCard'
import { chatStaysLive, isCardOnScreen } from './board-terminal-focus'
import { BoardTerminalCard, cardDisplayTitle } from './BoardTerminalCard'
import { sourceOf } from './asset-source'
import type { CollectedAsset } from './dudu-ade-store-types'
import type { BoardCardChange } from './use-board-card-drag'
import type { BoardTerminalMeta } from './use-board-terminals'

/** Every card on the board, plus each terminal's or chat's asset panel. */
export function BoardCards({
  liveKeys,
  collapsedKeys,
  terminalKeySet,
  board,
  terminalsByKey,
  assets,
  assetsById,
  meta,
  terminalModels,
  highlightKey,
  zoom,
  folderName,
  folders,
  onCommitCard,
  onStartLink,
  focusedKey,
  onActivate,
  viewportRect
}: {
  liveKeys: string[]
  collapsedKeys: ReadonlySet<string>
  terminalKeySet: ReadonlySet<string>
  board: BoardLayout
  terminalsByKey: Map<string, BoardTerminal>
  assets: CollectedAsset[]
  assetsById: Map<string, CollectedAsset>
  meta: Map<string, BoardTerminalMeta>
  terminalModels: Record<string, TerminalAgentModel>
  highlightKey: string | null
  zoom: number
  folderName: (terminal: BoardTerminal) => string
  /** Full paths by card key, for the tooltip. */
  folders: Readonly<Record<string, string>>
  onCommitCard: (key: string, geometry: BoardCardGeometry, change: BoardCardChange) => void
  onStartLink: (key: string, event: React.PointerEvent) => void
  focusedKey: string | null
  onActivate: (key: string) => void
  viewportRect: BoardRect
}): React.JSX.Element {
  const panels = useMemo(
    () =>
      liveKeys
        .filter((key) => terminalKeySet.has(key) && !collapsedKeys.has(key))
        .map((key) => ({
          key,
          assets: panelAssets(assets, key, board.assetPanels[key], board.cards)
        })),
    [assets, liveKeys, terminalKeySet, collapsedKeys, board.assetPanels, board.cards]
  )
  return (
    <>
      {liveKeys.map((key) => {
        if (collapsedKeys.has(key)) {
          return null
        }
        const geometry = board.cards[key]
        const highlighted = highlightKey === key
        const terminal = terminalsByKey.get(key)
        if (terminal) {
          return (
            <BoardTerminalCard
              key={key}
              terminal={terminal}
              folderName={folderName(terminal)}
              folderPath={folders[key] ?? terminal.worktreePath}
              geometry={geometry}
              zoom={zoom}
              status={meta.get(key)?.status}
              unread={meta.get(key)?.unread}
              model={terminalModels[paneKeyOf(terminal)]}
              highlighted={highlighted}
              onCommitCard={onCommitCard}
              onStartLink={onStartLink}
              focused={focusedKey === key}
              onActivate={onActivate}
              displayTitle={cardDisplayTitle(terminal, board.names)}
              onScreen={
                terminal.hostId
                  ? isCardOnScreen(geometry, viewportRect)
                  : chatStaysLive(geometry, viewportRect, zoom, focusedKey === key)
              }
            />
          )
        }
        const note = board.notes[key]
        if (note) {
          return (
            <BoardNoteCard
              key={key}
              noteKey={key}
              note={note}
              geometry={geometry}
              zoom={zoom}
              highlighted={highlighted}
              onCommitCard={onCommitCard}
              onStartLink={onStartLink}
            />
          )
        }
        const asset = assetsById.get(key.slice('asset:'.length))
        return asset ? (
          <BoardAssetCard
            key={key}
            asset={asset}
            card={geometry}
            zoom={zoom}
            highlighted={highlighted}
            onCommitCard={onCommitCard}
            onStartLink={onStartLink}
          />
        ) : null
      })}
      {panels.map(({ key, assets: owned }) => (
        <BoardAssetPanel
          key={`panel:${key}`}
          cardKey={key}
          card={board.cards[key]}
          panel={board.assetPanels[key]}
          assets={owned}
          zoom={zoom}
          source={sourceOf(terminalsByKey.get(key))}
          others={otherCards(panels, key, board.names, terminalsByKey)}
          showEmpty={focusedKey === key}
        />
      ))}
    </>
  )
}

/** The other windows on the board, by the name their card goes by. */
function otherCards(
  panels: readonly { key: string }[],
  self: string,
  names: Readonly<Record<string, string>> | undefined,
  terminals: ReadonlyMap<string, BoardTerminal>
): { key: string; name: string }[] {
  return panels
    .filter((entry) => entry.key !== self)
    .map(({ key }) => ({ key, name: names?.[key] || terminals.get(key)?.title || key }))
}
