import { useMemo } from 'react'
import { paneKeyOf } from './board-agent-labels'
import { panelAssets } from './board-asset-panels'
import type { BoardTerminal } from './board-terminal-listing'
import { cardDisplayTitle } from './BoardTerminalCard'
import { useDuduAdeStore } from './dudu-ade-store'
import { nodeOutputs } from './node-outputs'
import { useAppStore } from '@/store'
import { memberLabel, type BoardRelay } from './relay'
import { nodeAgent, usageFor } from './relay-usage'
import { fileConflicts, nodeFiles } from './relay-conflicts'
import { statusLine } from './relay-process'
import { DEFAULT_ICON } from './relay-flow-layout'
import { iconOf } from './relay-icons'
import { TONE, type NodeCardView } from './RelayNodeCard'
import type { BoardTerminalMeta } from './use-board-terminals'

/** What every node card and popover shows, read once per render from the board's live state. */
export function useRelayViews(
  relay: BoardRelay,
  terminals: readonly BoardTerminal[],
  meta: Map<string, BoardTerminalMeta>
): Map<string, NodeCardView & { terminal?: BoardTerminal; paneKey?: string }> {
  const names = useDuduAdeStore((s) => s.board.names)
  const assetPanels = useDuduAdeStore((s) => s.board.assetPanels)
  const cards = useDuduAdeStore((s) => s.board.cards)
  const models = useDuduAdeStore((s) => s.terminalModels)
  const limits = useAppStore((s) => s.rateLimits)
  const assets = useDuduAdeStore((s) => s.assets)
  const activity = useDuduAdeStore((s) => s.agentActivity)
  return useMemo(() => {
    const clashes = fileConflicts(nodeFiles(relay, terminals, activity))
    const views = new Map<string, NodeCardView & { terminal?: BoardTerminal; paneKey?: string }>()
    for (const node of relay.nodes) {
      const terminal = node.cardKey ? terminals.find((t) => t.key === node.cardKey) : undefined
      const paneKey = terminal ? paneKeyOf(terminal) : undefined
      const modelInfo = paneKey ? models[paneKey] : undefined
      const model = modelInfo?.model ?? null
      const agent = nodeAgent(node, modelInfo)
      views.set(node.id, {
        node,
        terminal,
        paneKey,
        Icon: iconOf(
          relay.icons?.[node.id],
          node.conductor ? DEFAULT_ICON.conductor : DEFAULT_ICON.node
        ),
        agentModel: modelInfo,
        tone: TONE[agent] ?? TONE.claude,
        // Fall back to the node's configured AI label when a running window has not reported a specific model.
        model:
          model ?? (terminal ? memberLabel(node.member) : `${memberLabel(node.member)} (새 창)`),
        usage: usageFor(agent, limits, model),
        conflicts: clashes
          .filter((c) => c.a === node.id || c.b === node.id)
          .map((c) => relay.nodes.find((n) => n.id === (c.a === node.id ? c.b : c.a))?.role ?? ''),
        terminalName: terminal ? cardDisplayTitle(terminal, names) : undefined,
        status: statusLine(node, terminal ? meta.get(terminal.key)?.status : undefined),
        outputs: terminal
          ? nodeOutputs({
              // The result file exists once the node finished its ask.
              resultPath:
                node.file && node.state === 'done'
                  ? `${relay.worktreePath}/${node.file}`
                  : undefined,
              assets: panelAssets(assets, terminal.key, assetPanels[terminal.key], cards),
              activity,
              paneKey
            })
          : []
      })
    }
    return views
  }, [relay, terminals, meta, models, assets, activity, names, assetPanels, cards, limits])
}
