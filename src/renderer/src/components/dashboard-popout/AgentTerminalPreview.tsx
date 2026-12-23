/* eslint-disable max-lines -- Why: the preview's connect, replay and teardown share one effect. */
import {
  TERMINAL_VIEWPORT_MAX_COLS,
  TERMINAL_VIEWPORT_MAX_ROWS
} from '../../../../shared/terminal-viewport'
import { plainClickLinkHandlers, type PreviewTerminalLinkHandler } from './preview-terminal-links'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ITheme, Terminal } from '@xterm/xterm'
import { useShallow } from 'zustand/react/shallow'
import { composeActiveTerminalTheme } from '@/components/terminal-pane/terminal-appearance'
import { useSystemPrefersDark } from '@/components/terminal-pane/use-system-prefers-dark'
import { TerminalKittyKeyboardModeTracker } from '../../../../shared/terminal-kitty-keyboard-mode-tracker'
import { replayPreviewConnectionSnapshot } from './preview-terminal-snapshot-replay'
import { useEffectiveMacOptionAsAlt } from '@/lib/keyboard-layout/use-effective-mac-option-as-alt'
import {
  buildPreviewAppearanceOptions,
  buildPreviewTerminalOptions,
  previewAdvertisesKittyKeyboard
} from './preview-terminal-options'
import { syncPreviewTerminalLigatures } from './preview-terminal-ligatures'
import type { DashboardCardTerminalInput } from '../../../../shared/dashboard-snapshot'
import { terminalPreviewUnavailableMessage } from './terminal-preview-unavailable-message'
import { resolveEffectiveTerminalAppearance } from '@/lib/terminal-theme'
import { cn } from '@/lib/utils'
import { useAppStore } from '@/store'
import { createPreviewGridClaim } from './preview-grid-claim'
import { createPreviewBoxFit } from './preview-terminal-box-fit'
import {
  openStandaloneTerminal,
  type StandaloneTerminal
} from '../standalone-terminal/open-standalone-terminal'
import type { TerminalPreviewDataPayload } from '../../../../shared/terminal-preview'
import { terminalPreviewApiFor } from './terminal-preview-api'
import type {
  TerminalPreviewClient,
  TerminalPreviewConnection
} from './remote-runtime-terminal-preview-api'
import { RemotePreviewStatus } from './RemotePreviewStatus'
import { DUDU_ADE_COPY } from '../dudu-ade/dudu-ade-copy'

import { LinkActionPopover } from '@/components/link-actions/LinkActionPopover'
import {
  closeLinkActionRequest,
  type LinkActionRequest
} from '@/components/link-actions/link-action-request'
import { installDashboardPreviewLinkInteraction } from './dashboard-preview-link-interaction'
import type { DashboardPreviewLinkSource } from './dashboard-preview-http-actions'

const PREVIEW_SCROLLBACK_ROWS = 24
// Preview snapshots bound history; pane scrollback would only cost memory.
const PREVIEW_SCROLLBACK_BUFFER_ROWS = 1000
const FALLBACK_COLS = 80
const FALLBACK_ROWS = 24
const RESYNC_RETRY_DELAY_MS = 150

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

/** Claim the dialog’s grid, retaining real PTY dimensions when another owner requires scaling; stream input/output through a DOM renderer without WebGL. */

export function AgentTerminalPreview({
  ptyId,
  terminalInput = null,
  className,
  onRequestClose,
  linkSource,
  onBrowserForeground,
  claimPtyGrid = true,
  gridClaimToken,
  replayRows = PREVIEW_SCROLLBACK_ROWS,
  scrollbackBufferRows = PREVIEW_SCROLLBACK_BUFFER_ROWS,
  focusOnConnect = true,
  openLinksOnClick = false,
  onLinkLost
}: {
  ptyId: string
  /** Host-input facts relayed with the card; null routes bytes by client OS. */
  terminalInput?: DashboardCardTerminalInput | null
  className?: string
  onRequestClose?: () => void
  linkSource?: DashboardPreviewLinkSource
  onBrowserForeground?: () => void
  /** Board cards only scale to their box; resizing the PTY would reflow the user's real pane. */
  claimPtyGrid?: boolean
  /** When set, the grid is claimed only as this value changes, not on every box resize (board card drags). */
  gridClaimToken?: string
  /** History rows replayed on connect; a dialog needs little, a board card is read at length. */
  replayRows?: number
  scrollbackBufferRows?: number
  /** Many board cards connect at once; none may steal keyboard focus. */
  focusOnConnect?: boolean
  /** Board cards open a web link on a plain click; panes keep Mod+click. */
  openLinksOnClick?: boolean
  /** A paired Mac's link dropped, and with it any size this view had claimed there. */
  onLinkLost?: () => void
}): React.JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null)
  const terminalRef = useRef<Terminal | null>(null)
  const [linkRequest, setLinkRequest] = useState<LinkActionRequest | null>(null)
  const linkSourceRef = useRef(linkSource)
  const openLinksOnClickRef = useRef(openLinksOnClick)
  const browserForegroundRef = useRef(onBrowserForeground)
  const settings = useAppStore((state) => state.settings)
  const systemPrefersDark = useSystemPrefersDark()
  const macOptionAsAlt = useEffectiveMacOptionAsAlt(settings?.terminalMacOptionAsAlt)
  // Read live settings without terminal remount, PTY reconnect or snapshot repaint.
  const settingsRef = useRef(settings)
  const macOptionAsAltRef = useRef(macOptionAsAlt)
  const terminalInputRef = useRef(terminalInput)
  const onRequestCloseRef = useRef(onRequestClose)
  const claimPtyGridRef = useRef(claimPtyGrid)
  const gridClaimTokenRef = useRef(gridClaimToken)
  // Read at connect only; changing them does not reconnect a live preview.
  const replayRowsRef = useRef(replayRows)
  const scrollbackBufferRowsRef = useRef(scrollbackBufferRows)
  const gridClaimRef = useRef<{ schedule: () => void } | null>(null)
  const focusOnConnectRef = useRef(focusOnConnect)
  const { terminalTheme: composedTheme, terminalMode } = useMemo(() => {
    if (!settings) {
      return { terminalTheme: null, terminalMode: 'dark' as const }
    }
    const appearance = resolveEffectiveTerminalAppearance(settings, systemPrefersDark)
    const theme = composeActiveTerminalTheme(appearance.theme, settings)
    return { terminalTheme: theme, terminalMode: appearance.mode }
  }, [settings, systemPrefersDark])
  // Settings arrive as cloned snapshots; compare theme values before reconnecting.
  const retainTheme = useShallow((theme: ITheme | null) => theme)
  const terminalTheme = retainTheme(composedTheme)
  const terminalMinimumContrastRatio = settings?.terminalMinimumContrastRatio
  // A null snapshot means the serializer cannot find the PTY; show unavailable instead of a blank terminal.
  const [ptyGone, setPtyGone] = useState(false)
  const [connection, setConnection] = useState<TerminalPreviewConnection | null>(null)
  const previewApiRef = useRef<TerminalPreviewClient | null>(null)
  const [hasScreen, setHasScreen] = useState(false)
  const onLinkLostRef = useRef(onLinkLost)

  // Refresh committed refs in layout before xterm’s next native keydown; passive effects can miss a newly relayed input profile.
  useLayoutEffect(() => {
    linkSourceRef.current = linkSource
    browserForegroundRef.current = onBrowserForeground
    settingsRef.current = settings
    macOptionAsAltRef.current = macOptionAsAlt
    terminalInputRef.current = terminalInput
    onRequestCloseRef.current = onRequestClose
    onLinkLostRef.current = onLinkLost
  }, [
    settings,
    macOptionAsAlt,
    terminalInput,
    onRequestClose,
    linkSource,
    onBrowserForeground,
    onLinkLost
  ])

  useLayoutEffect(() => {
    claimPtyGridRef.current = claimPtyGrid
    gridClaimTokenRef.current = gridClaimToken
    if (claimPtyGrid && gridClaimToken !== undefined) {
      gridClaimRef.current?.schedule()
    }
  }, [claimPtyGrid, gridClaimToken])

  // Font changes retain the replay-driven fit, grid claim and input-owner reset.
  useEffect(() => {
    setPtyGone(false)
    setConnection(null)
    setHasScreen(false)
    const container = containerRef.current
    if (!container) {
      return
    }
    let disposed = false
    let standalone: StandaloneTerminal | null = null
    let terminal: Terminal | null = null
    let offData: (() => void) | null = null
    const previewApi = terminalPreviewApiFor(ptyId)
    previewApiRef.current = previewApi
    const offConnection = previewApi.onConnection?.((next) => {
      setConnection(next)
      if (next.state === 'recovering') {
        onLinkLostRef.current?.()
      }
    })
    let linkDefaults: PreviewTerminalLinkHandler | undefined
    let linkInteraction: ReturnType<typeof installDashboardPreviewLinkInteraction> | null = null
    const sendInput = (data: string): boolean | Promise<boolean> => previewApi.input(ptyId, data)
    const installLinks = (): void => {
      if (!terminal || !linkSourceRef.current) {
        return
      }
      linkInteraction = installDashboardPreviewLinkInteraction(terminal, {
        getSettings: () => settingsRef.current,
        getSource: () => linkSourceRef.current,
        onForegroundOpen: () => browserForegroundRef.current,
        request: setLinkRequest,
        sendInput,
        defaultHandlers: linkDefaults
      })
    }
    const linkHandlers = (defaults: PreviewTerminalLinkHandler): PreviewTerminalLinkHandler => {
      linkDefaults = defaults
      return {
        activate: (event, uri, range) => linkInteraction?.handlers.activate(event, uri, range),
        hover: (event, uri, range) => linkInteraction?.handlers.hover?.(event, uri, range),
        leave: (event, uri, range) => linkInteraction?.handlers.leave?.(event, uri, range)
      }
    }
    // Why one read: the xterm's advertisement and its mirror must never disagree.
    const mountTerminalInput = terminalInputRef.current
    // Parse the same output as the pane so input policy sees the TUI’s negotiated kitty flags.
    const kittyKeyboardModes = new TerminalKittyKeyboardModeTracker({
      kittyKeyboard: previewAdvertisesKittyKeyboard(mountTerminalInput)
    })
    let refreshInFlight = false
    let refreshAgain = false
    let retryTimer: ReturnType<typeof setTimeout> | null = null
    const pendingLivePayloads: Extract<TerminalPreviewDataPayload, { type: 'data' }>[] = []

    const boxFit = createPreviewBoxFit({ container, getTerminal: () => terminal })

    const gridClaim = createPreviewGridClaim({
      ptyId,
      previewApi,
      container,
      getTerminal: () => terminal
    })
    gridClaimRef.current = gridClaim
    // Box growth/shrink (window resize) changes the reachable grid.
    const boxResizeObserver =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => {
            boxFit.schedule()
            if (claimPtyGridRef.current && gridClaimTokenRef.current === undefined) {
              gridClaim.schedule()
            }
          })
    if (container.parentElement) {
      boxResizeObserver?.observe(container.parentElement)
    }
    boxResizeObserver?.observe(container)

    const writeReplayed = (chunk: string, onDone?: () => void, live = false): void => {
      standalone?.write(chunk, {
        live,
        onDone: () => {
          boxFit.schedule()
          onDone?.()
        }
      })
    }

    const writeLive = (payload: Extract<TerminalPreviewDataPayload, { type: 'data' }>): void => {
      if (!terminal) {
        pendingLivePayloads.push(payload)
        return
      }
      writeReplayed(
        payload.data,
        () => {
          if (!disposed) {
            void previewApi.ack(ptyId, payload.bytes)
          }
        },
        true
      )
    }

    const replayConnection = (
      connection: Awaited<ReturnType<typeof previewApi.connect>>,
      replaceExisting: boolean,
      requestRefresh: () => void
    ): void => {
      const snap = connection.snapshot!
      const cols = clamp(snap.cols ?? FALLBACK_COLS, 2, TERMINAL_VIEWPORT_MAX_COLS)
      const rows = clamp(snap.rows ?? FALLBACK_ROWS, 2, TERMINAL_VIEWPORT_MAX_ROWS)
      if (!terminal) {
        standalone = openStandaloneTerminal({
          container,
          options: buildPreviewTerminalOptions({
            settings: settingsRef.current,
            terminalInput: mountTerminalInput,
            macOptionIsMeta: macOptionAsAltRef.current === 'true',
            theme: terminalTheme,
            themeMode: terminalMode,
            cols,
            rows,
            scrollback: scrollbackBufferRowsRef.current
          }),
          kittyKeyboardModes,
          sessionKey: ptyId,
          sendInput: (data) =>
            linkInteraction ? linkInteraction.sendInput(data) : sendInput(data),
          ...(linkSourceRef.current
            ? { linkHandlers }
            : openLinksOnClickRef.current
              ? { linkHandlers: plainClickLinkHandlers }
              : {}),
          answersQueries: false,
          getSettings: () => settingsRef.current,
          getMacOptionAsAlt: () => macOptionAsAltRef.current,
          getTerminalInput: () => terminalInputRef.current,
          requestClose: () => onRequestCloseRef.current?.()
        })
        if (!standalone) {
          return
        }
        terminal = standalone.terminal
        terminalRef.current = terminal
        setHasScreen(true)
        installLinks()
      } else if (replaceExisting) {
        // Why: keep the old frame visible during capture, then atomically replace it once the authoritative snapshot arrives.
        terminal.resize(cols, rows)
        linkInteraction?.dispose()
        linkInteraction = null
        terminal.reset()
        installLinks()
      }
      replayPreviewConnectionSnapshot({
        snapshot: snap,
        replay: connection.replay,
        kittyKeyboardModes,
        write: (chunk, live) => writeReplayed(chunk, undefined, live)
      })
      for (const payload of pendingLivePayloads.splice(0)) {
        writeLive(payload)
      }
      if (connection.resyncRequired) {
        refreshAgain = false
        // Why: sustained output can overflow every capture; delay retries so recovery cannot spin two serializations per event-loop turn.
        writeReplayed('', () => {
          if (disposed || retryTimer) {
            return
          }
          retryTimer = setTimeout(() => {
            retryTimer = null
            requestRefresh()
          }, RESYNC_RETRY_DELAY_MS)
        })
      } else if (refreshAgain) {
        refreshAgain = false
        // Queue behind every replay write so replacement never clears a half-parsed frame.
        writeReplayed('', requestRefresh)
      }
      boxFit.schedule()
      if (claimPtyGridRef.current) {
        gridClaim.schedule()
      }
      if (focusOnConnectRef.current) {
        terminal.focus()
      }
    }

    const releaseTerminal = (): void => {
      offData?.()
      offData = null
      linkInteraction?.dispose()
      linkInteraction = null
      standalone?.dispose()
      standalone = null
      terminal = null
      terminalRef.current = null
      void previewApi.unsubscribe(ptyId)
    }

    const setup = async (replaceExisting = false): Promise<void> => {
      if (refreshInFlight) {
        refreshAgain = true
        return
      }
      refreshInFlight = true
      // Why: a failed or absent transport must show the unavailable message, not a blank dialog.
      const connection = await previewApi
        .connect(ptyId, { scrollbackRows: replayRowsRef.current })
        .catch(() => null)
      if (disposed) {
        return
      }
      if (connection?.unreachable) {
        // The link is down, not the terminal: keep the last frame and wait for the client's resync.
        refreshInFlight = false
        if (refreshAgain) {
          refreshAgain = false
          void setup(true)
        }
        return
      }
      if (!connection?.snapshot) {
        refreshInFlight = false
        setPtyGone(true)
        releaseTerminal()
        return
      }
      refreshInFlight = false
      if (!connection.resyncRequired && retryTimer) {
        clearTimeout(retryTimer)
        retryTimer = null
      }
      replayConnection(connection, replaceExisting, () => void setup(true))
    }

    offData = previewApi.onData((payload) => {
      if (payload.ptyId !== ptyId) {
        return
      }
      if (payload.type === 'resync') {
        void setup(true)
        return
      }
      writeLive(payload)
    })

    void setup()

    return () => {
      disposed = true
      offConnection?.()
      boxFit.dispose()
      if (retryTimer) {
        clearTimeout(retryTimer)
      }
      gridClaim.dispose()
      gridClaimRef.current = null
      boxResizeObserver?.disconnect()
      releaseTerminal()
    }
  }, [
    ptyId,
    terminalTheme,
    terminalMode,
    terminalMinimumContrastRatio,
    settings?.terminalFontSize,
    settings?.terminalFontFamily,
    settings?.terminalFontWeight,
    settings?.terminalFontWeightBold,
    settings?.terminalLineHeight,
    settings?.terminalLigatures
  ])

  // Apply appearance and OS Option-as-Alt changes without reconnecting the PTY or repainting its snapshot.
  useEffect(() => {
    const terminal = terminalRef.current
    if (!terminal) {
      return
    }
    Object.assign(
      terminal.options,
      buildPreviewAppearanceOptions(settings, macOptionAsAlt === 'true')
    )
    syncPreviewTerminalLigatures(terminal, settings)
  }, [settings, macOptionAsAlt])

  return (
    // Fix the box to the viewport so snapshot geometry cannot resize the dialog; fit/clip the true PTY frame at its cursor end.
    <div
      data-agent-terminal-preview
      className={cn(
        'relative flex h-[calc(100vh-140px)] w-full flex-col overflow-hidden bg-background p-1.5',
        className
      )}
      style={terminalTheme?.background ? { backgroundColor: terminalTheme.background } : undefined}
    >
      {linkRequest ? (
        <LinkActionPopover
          request={linkRequest}
          onClose={(dismissed) =>
            setLinkRequest((current) => closeLinkActionRequest(current, dismissed))
          }
          onOpenSettings={onBrowserForeground ?? null}
        />
      ) : null}
      {ptyGone ? (
        <div className="absolute inset-0 flex items-center justify-center px-2.5 py-8 text-center text-[11px] text-muted-foreground">
          {terminalPreviewUnavailableMessage({ ptyId })}
        </div>
      ) : null}
      {/* In the flow, not over it: the user is asked to read the screen before deciding. */}
      {connection && !ptyGone ? (
        <RemotePreviewStatus
          connection={connection}
          onResolveHeld={(decision) => previewApiRef.current?.resolveHeldInput?.(decision)}
          onDismissUnconfirmed={() => previewApiRef.current?.dismissUnconfirmedInput?.()}
        />
      ) : null}
      <div
        aria-hidden={ptyGone || undefined}
        className={cn(
          'flex min-h-0 w-full flex-1 items-end overflow-hidden transition-opacity motion-reduce:transition-none',
          ptyGone && 'invisible',
          connection?.state === 'recovering' && 'opacity-50'
        )}
      >
        <div ref={containerRef} className="origin-bottom-left" />
      </div>
      {connection?.state === 'recovering' && !hasScreen && !ptyGone ? (
        <div className="absolute inset-0 flex items-center justify-center px-4 text-center text-xs text-muted-foreground">
          {DUDU_ADE_COPY.remoteFirstConnect}
        </div>
      ) : null}
    </div>
  )
}
