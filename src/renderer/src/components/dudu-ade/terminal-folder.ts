import { useEffect, useMemo, useRef, useState } from 'react'
import type { TerminalAgentModel } from '../../../../shared/dudu-ade-terminal-models'
import { paneKeyOf } from './board-agent-labels'
import type { BoardTerminal } from './board-terminal-listing'

const FOLDER_POLL_MS = 5_000

/** Where a window is now, short: its workspace's name there, the way down inside it, or the folder it moved to. */
export function folderLabel(cwd: string | undefined, root: string, workspace: string): string {
  const at = cwd?.replace(/\/+$/, '')
  if (!at || at === root) {
    return workspace
  }
  return at.startsWith(`${root}/`)
    ? `${workspace}${at.slice(root.length)}`
    : at.split('/').at(-1) || workspace
}

/** The folder each of this Mac's terminals is in now, by card key; a window keeps its workspace when it moves away. */
export function useTerminalFolders(
  terminals: readonly BoardTerminal[],
  models: Readonly<Record<string, TerminalAgentModel>>
): Readonly<Record<string, string>> {
  const [folders, setFolders] = useState<Record<string, string>>({})
  const latest = useRef(terminals)
  latest.current = terminals
  // The list renews every few seconds; only windows coming and going are worth an early read.
  const windows = terminals.map((terminal) => terminal.ptyId).join()
  useEffect(() => {
    let live = true
    const read = async (): Promise<void> => {
      const found = await Promise.all(
        latest.current.map(async ({ key, ptyId, hostId, chat }) => {
          const cwd =
            ptyId && !hostId && !chat ? await window.api.pty.getCwd(ptyId).catch(() => '') : ''
          return [key, cwd] as const
        })
      )
      const next = Object.fromEntries(found.filter(([, cwd]) => cwd))
      if (live) {
        setFolders((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next))
      }
    }
    void read()
    const interval = setInterval(() => void read(), FOLDER_POLL_MS)
    return () => {
      live = false
      clearInterval(interval)
    }
  }, [windows])
  // A shell reports its folder at the prompt, so after `cd there && claude` only the agent's own process knows.
  return useMemo(
    () => ({
      ...folders,
      ...Object.fromEntries(
        terminals.flatMap((terminal) => {
          const cwd = models[paneKeyOf(terminal)]?.cwd
          return cwd ? [[terminal.key, cwd]] : []
        })
      )
    }),
    [folders, terminals, models]
  )
}
