import type { IBufferRange, ILink, ILinkHandler, Terminal } from '@xterm/xterm'
import { WebLinksAddon } from '@xterm/addon-web-links'
import { installGuardedLinkProviderRegistration } from '@/lib/pane-manager/terminal-link-provider-guard'
import { isTerminalHttpLinkActivation } from '@/components/terminal-pane/terminal-http-link-activation'
import { isWindowsAbsolutePathLike } from '../../../../shared/cross-platform-path'
import { TERMINAL_HTTP_URL_REGEX } from '../../../../shared/terminal-http-url-extraction'
import { buildCandidateLogicalLinesForBufferPosition } from '../../../../shared/terminal-link-buffer-hit-testing'
import { extractTerminalFileLinkReadings } from '../../../../shared/terminal-links'
import { classifyTerminalOscLinkTarget } from '../../../../shared/terminal-osc-link-target'
import { rangeForParsedFileLink } from '../../../../shared/wrapped-terminal-link-ranges'

export type PreviewTerminalLinkHandler = Omit<ILinkHandler, 'activate' | 'leave'> & {
  activate(event: MouseEvent, uri: string, range?: IBufferRange): void
  leave?(event: MouseEvent, uri: string, range?: IBufferRange): void
  /** Also linkify plain-text file:// URIs and local absolute paths in the terminal buffer (board cards). */
  detectLocalFilePaths?: boolean
}

export type PreviewTerminalLinkHandlers =
  | PreviewTerminalLinkHandler
  | ((defaults: PreviewTerminalLinkHandler) => PreviewTerminalLinkHandler)

function isAbsoluteLocalPath(pathText: string): boolean {
  return pathText.startsWith('/') || isWindowsAbsolutePathLike(pathText)
}

// Why: a plain click on agent output must never launch a program, so runnable files are only revealed in Finder.
const RUNNABLE_FILE =
  /\.(app|command|sh|bash|zsh|tool|terminal|pkg|mpkg|dmg|scpt|applescript|workflow|action|jar|exe|bat|cmd|ps1|msi|webloc|inetloc|fileloc)\/?$/i

export function isRunnableFilePath(pathText: string): boolean {
  return RUNNABLE_FILE.test(pathText)
}

function openLocalPath(filePath: string): void {
  const open = isRunnableFilePath(filePath)
    ? window.api.shell.openPath
    : window.api.shell.openFilePath
  void Promise.resolve(open(filePath, 'local')).catch(() => undefined)
}

/** Route http(s) URLs to openUrl and local file:// URIs or absolute paths to the system default opener. */
export function openPreviewTerminalUri(uri: string): void {
  const target = classifyTerminalOscLinkTarget(uri, {
    windowsPathsFirst: false,
    allowUncHost: false
  })
  if (!target) {
    return
  }
  if (target.kind === 'url') {
    void window.api.shell.openUrl(uri).catch(() => undefined)
    return
  }
  if (target.kind === 'file-url') {
    openLocalPath(target.target.filePath)
    return
  }
  if (isAbsoluteLocalPath(target.link.pathText)) {
    openLocalPath(target.link.pathText)
  }
}

function registerPreviewFileLinkProvider(
  terminal: Terminal,
  effectiveHandlers: PreviewTerminalLinkHandler
): void {
  if (typeof terminal.registerLinkProvider !== 'function') {
    return
  }
  terminal.registerLinkProvider({
    provideLinks(bufferLineNumber, callback) {
      const buffer = terminal.buffer?.active
      if (!buffer || typeof buffer.getLine !== 'function') {
        callback(undefined)
        return
      }
      const seen = new Set<string>()
      const links: ILink[] = []
      for (const logicalLine of buildCandidateLogicalLinesForBufferPosition(
        buffer,
        bufferLineNumber
      )) {
        for (const parsed of extractTerminalFileLinkReadings(logicalLine.text).links) {
          if (!isAbsoluteLocalPath(parsed.pathText)) {
            continue
          }
          const range = rangeForParsedFileLink(logicalLine, parsed.startIndex, parsed.endIndex)
          if (!range || range.start.y > bufferLineNumber || range.end.y < bufferLineNumber) {
            continue
          }
          const key = `${range.start.y}:${range.start.x}-${range.end.y}:${range.end.x}`
          if (seen.has(key)) {
            continue
          }
          seen.add(key)
          links.push({
            range,
            text: parsed.displayText,
            activate: (event) => effectiveHandlers.activate(event, parsed.pathText, range),
            hover: (event) => effectiveHandlers.hover?.(event, parsed.pathText, range),
            leave: (event) => effectiveHandlers.leave?.(event, parsed.pathText, range)
          })
        }
      }
      callback(links.length > 0 ? links : undefined)
    }
  })
}

/** Opens a web or local file link on a plain left click (a drag still selects text); used where Mod+click is not discoverable. */
export function plainClickLinkHandlers(
  defaults: PreviewTerminalLinkHandler
): PreviewTerminalLinkHandler {
  return {
    ...defaults,
    detectLocalFilePaths: true,
    activate: (event, uri) => {
      if (event.button !== 0 || event.altKey) {
        return
      }
      event.preventDefault()
      openPreviewTerminalUri(uri)
    }
  }
}

/** Use pane-style Mod+click but open externally because pop-outs have no workspace-scoped browser pane. */
export function installPreviewTerminalLinks(
  terminal: Terminal,
  handlers?: PreviewTerminalLinkHandlers
): void {
  const activate = (event: MouseEvent, uri: string): void => {
    if (!isTerminalHttpLinkActivation(event)) {
      return
    }
    event.preventDefault()
    openPreviewTerminalUri(uri)
    terminal.clearSelection()
  }
  // Why: the preview has no pane tooltip; the native title still shows the destination before a Mod+click.
  const hover = (_event: MouseEvent, uri: string): void => {
    terminal.element?.setAttribute('title', uri)
  }
  const leave = (): void => {
    terminal.element?.removeAttribute('title')
  }
  const resolvedHandlers =
    typeof handlers === 'function' ? handlers({ activate, hover, leave }) : handlers
  const effectiveHandlers: PreviewTerminalLinkHandler = resolvedHandlers ?? {
    activate,
    hover,
    leave
  }
  // Guard providers before registration; xterm can throw on pathological wrapped lines and escape to window.onerror.
  installGuardedLinkProviderRegistration(terminal)
  if (effectiveHandlers.detectLocalFilePaths) {
    registerPreviewFileLinkProvider(terminal, effectiveHandlers)
  }
  terminal.loadAddon(
    new WebLinksAddon(effectiveHandlers.activate, {
      hover: effectiveHandlers.hover,
      leave: effectiveHandlers.leave,
      urlRegex: TERMINAL_HTTP_URL_REGEX
    })
  )
  // Why: without a linkHandler xterm's OSC 8 default confirm()s and window.open()s, which Electron blocks (#34229).
  terminal.options.linkHandler = effectiveHandlers
}
