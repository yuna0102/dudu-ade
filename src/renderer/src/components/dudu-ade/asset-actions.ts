import { toast } from 'sonner'
import { useAppStore } from '@/store'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host'
import { openDetectedFilePath } from '@/components/terminal-pane/terminal-file-open-routing'
import { revealDashboardAgent } from '@/components/dashboard/reveal-dashboard-agent'
import type { CollectedAsset } from './dudu-ade-store'
import { useDuduAdeStore } from './dudu-ade-store'

/** The workspace becomes the next stop in the history, so going back returns to the panel left here. */
function leaveFor(asset: CollectedAsset): void {
  useAppStore.getState().recordWorktreeVisit(asset.source.worktreeId)
  useDuduAdeStore.getState().closePanel()
}

/** Opens through the terminal link path, so Markdown, image and PDF land in the editor preview and HTML in the browser pane. */
export function openCollectedAsset(asset: CollectedAsset): void {
  if (asset.kind === 'artifact-link') {
    // Opens in the lightbox's own claude.ai webview, so the page stays inside Dudu ADE.
    useDuduAdeStore.getState().setPreviewAsset(asset.id)
    return
  }
  if (asset.kind === 'document') {
    // Office files have no viewer here; their own app opens them.
    void window.api.shell.openFilePath(asset.location, LOCAL_EXECUTION_HOST_ID)
    return
  }
  leaveFor(asset)
  openDetectedFilePath(asset.location, null, null, {
    worktreeId: asset.source.worktreeId,
    worktreePath: asset.source.worktreePath
  })
}

export function revealAssetSourceTerminal(asset: CollectedAsset): void {
  leaveFor(asset)
  revealDashboardAgent({
    repoId: '',
    worktreeId: asset.source.worktreeId,
    tabId: asset.source.tabId,
    leafId: asset.source.leafId
  })
}

export async function copyAssetLocation(asset: CollectedAsset): Promise<void> {
  try {
    await window.api.ui.writeClipboardText(asset.location)
    toast.success(asset.location)
  } catch {}
}
