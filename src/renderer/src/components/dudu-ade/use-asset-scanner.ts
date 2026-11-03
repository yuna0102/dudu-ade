import { useEffect } from 'react'
import { userNamedFileAccess } from '@/lib/local-file-access'
import {
  extractAssetReferences,
  homeDirFromPath,
  joinWrappedRows
} from './asset-path-extraction'
import {
  listLocalBoardTerminals,
  readLocalTerminalTail,
  type BoardTerminal
} from './board-terminal-listing'
import { collectedAssetId, useDuduAdeStore, type CollectedAsset } from './dudu-ade-store'

export const ASSET_SCAN_INTERVAL_MS = 20_000
const TAIL_LINES_PER_SCAN = 400

// Output time already scanned, per terminal key; unchanged terminals cost no read.
const scannedOutputAt = new Map<string, number>()
// Paths verified on disk (true) or missing (false), so repeat mentions skip the stat.
const pathExistence = new Map<string, boolean>()
let scanInFlight: Promise<void> | null = null

async function localFileExists(path: string): Promise<boolean> {
  const known = pathExistence.get(path)
  if (known !== undefined) {
    return known
  }
  let exists = false
  try {
    const stat = await window.api.fs.stat({ filePath: path, access: userNamedFileAccess() })
    exists = !stat.isDirectory
  } catch {
    exists = false
  }
  pathExistence.set(path, exists)
  return exists
}

async function scanTerminal(
  terminal: BoardTerminal
): Promise<Omit<CollectedAsset, 'firstSeenAt' | 'lastSeenAt'>[]> {
  const read = await readLocalTerminalTail(terminal.handle, TAIL_LINES_PER_SCAN)
  const lines = joinWrappedRows(read.tail, read.tailRows)
  const references = extractAssetReferences(lines, {
    baseDir: terminal.worktreePath,
    homeDir: homeDirFromPath(terminal.worktreePath)
  })
  const assets: Omit<CollectedAsset, 'firstSeenAt' | 'lastSeenAt'>[] = []
  for (const reference of references) {
    if (reference.kind !== 'artifact-link' && !(await localFileExists(reference.location))) {
      continue
    }
    assets.push({
      id: collectedAssetId(reference.kind, reference.location),
      kind: reference.kind,
      location: reference.location,
      source: {
        terminalTitle: terminal.title,
        worktreeId: terminal.worktreeId,
        worktreePath: terminal.worktreePath,
        branch: terminal.branch,
        tabId: terminal.tabId,
        leafId: terminal.leafId
      }
    })
  }
  return assets
}

/** One pass over every local terminal with new output since its last scan. */
export function scanTerminalsForAssets(options: { force?: boolean } = {}): Promise<void> {
  if (scanInFlight) {
    return scanInFlight
  }
  scanInFlight = (async () => {
    try {
      const terminals = await listLocalBoardTerminals()
      for (const terminal of terminals) {
        const outputAt = terminal.lastOutputAt ?? 0
        if (!options.force && scannedOutputAt.get(terminal.key) === outputAt) {
          continue
        }
        try {
          const found = await scanTerminal(terminal)
          scannedOutputAt.set(terminal.key, outputAt)
          useDuduAdeStore.getState().recordAssets(found, Date.now())
        } catch {
          // One unreadable terminal must not stop the rest of the pass.
        }
      }
    } catch {
      // Runtime not ready yet; the next interval retries.
    } finally {
      scanInFlight = null
    }
  })()
  return scanInFlight
}

/** Background collector: runs while the app is open so assets gather even with the gallery closed. */
export function useAssetScanner(): void {
  useEffect(() => {
    const first = setTimeout(() => void scanTerminalsForAssets(), 5_000)
    const interval = setInterval(() => void scanTerminalsForAssets(), ASSET_SCAN_INTERVAL_MS)
    return () => {
      clearTimeout(first)
      clearInterval(interval)
    }
  }, [])
}
