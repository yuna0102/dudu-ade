import { isRemoteRuntimePtyId } from '../../../../shared/remote-runtime/remote-runtime-pty-id'
import {
  createRemoteRuntimeTerminalPreview,
  type TerminalPreviewClient
} from './remote-runtime-terminal-preview-api'

/** A paired host's pane previews from that host, over a client of its own; everything else from this app's main process. */
export function terminalPreviewApiFor(ptyId: string): TerminalPreviewClient {
  return isRemoteRuntimePtyId(ptyId)
    ? createRemoteRuntimeTerminalPreview()
    : window.api.terminalPreview
}
