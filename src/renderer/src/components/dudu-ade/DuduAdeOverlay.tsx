import { useEffect, useRef } from 'react'
import { ArrowLeft, ArrowRight, Sparkles, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useAppStore } from '@/store'
import {
  canGoBackWorktreeHistory,
  canGoForwardWorktreeHistory
} from '@/store/slices/worktree-nav-history'
import { AgentsPanel } from './AgentsPanel'
import { useBoardSetup } from './board-setup'
import { BrainPanel } from './BrainPanel'
import { AGENTS_COPY } from './agents-copy'
import { useBoardFocusGuard } from './use-board-focus-guard'
import { CommandBar, useCommandBarKey } from './CommandBar'
import { useCommandBar } from './command-bar-store'
import { DUDU_ADE_COPY } from './dudu-ade-copy'
import { useDuduAdeStore } from './dudu-ade-store'
import { useFormSavedWatch } from './form-saved'
import { GuideBookButton, GuideLayer } from './GuideTour'
import { InfiniteBoard } from './InfiniteBoard'
import { SurfaceSwitch } from './SurfaceSwitch'
import { VoicePanel } from './VoicePanel'
import { useAppleDictation } from './use-apple-dictation'
import { useOnlyPairedMac } from './use-only-paired-mac'
import { usePanelHistory } from './use-panel-history'
import { useAssetScanner } from './use-asset-scanner'
import { useTerminalModelPoller } from './use-board-terminals'

/** The title bar's back and forward, for screens that cover it. */
function HistoryButtons(): React.JSX.Element {
  const back = useAppStore(canGoBackWorktreeHistory)
  const forward = useAppStore(canGoForwardWorktreeHistory)
  const { goBackWorktree, goForwardWorktree } = useAppStore.getState()
  return (
    <>
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label="뒤로"
        title="뒤로"
        disabled={!back}
        onClick={goBackWorktree}
      >
        <ArrowLeft />
      </Button>
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label="앞으로"
        title="앞으로"
        disabled={!forward}
        onClick={goForwardWorktree}
      >
        <ArrowRight />
      </Button>
    </>
  )
}

/** Board and Brain (what the windows made) layered over the workbench; the tab/split workspace underneath stays mounted. */
export function DuduAdeOverlay({
  reserveWindowControls
}: {
  /** The left sidebar is closed, so macOS traffic lights sit over this header. */
  reserveWindowControls: boolean
}): React.JSX.Element {
  useAssetScanner()
  useBoardSetup()
  useFormSavedWatch()
  useTerminalModelPoller()
  const panel = useDuduAdeStore((s) => s.panel)
  const boardHostId = useDuduAdeStore((s) => s.boardHostId)
  const closePanel = useDuduAdeStore((s) => s.closePanel)
  usePanelHistory()
  useCommandBarKey()
  useOnlyPairedMac()
  useAppleDictation()
  const rootRef = useRef<HTMLDivElement>(null)
  useBoardFocusGuard(rootRef, panel !== null)

  useEffect(() => {
    if (!panel) {
      return
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      // The large asset preview handles its own Escape first.
      if (
        event.key === 'Escape' &&
        event.target === document.body &&
        !useDuduAdeStore.getState().previewAssetId
      ) {
        closePanel()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [panel, closePanel])

  if (!panel) {
    return (
      <>
        <CommandBar />
        <GuideLayer />
      </>
    )
  }
  const whole = panel === 'assets' || panel === 'voice'
  return (
    <>
      <CommandBar />
      <GuideLayer />
      <div
        ref={rootRef}
        className={cn(
          'inset-0 flex flex-col bg-background',
          // Brain and Voice take the whole window; the board keeps the sidebars beside it.
          whole ? 'fixed z-[47]' : 'absolute z-30'
        )}
        style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
      >
        <div
          className={cn(
            'flex h-9 shrink-0 items-center gap-1 border-b border-border pr-2',
            whole || reserveWindowControls ? 'pl-20' : 'pl-2'
          )}
          style={{ paddingRight: 'calc(var(--window-controls-width, 0px) + 8px)' }}
        >
          {whole ? <HistoryButtons /> : null}
          <SurfaceSwitch compact />
          <span className="px-2 text-xs font-semibold">
            {panel === 'agents'
              ? AGENTS_COPY.group
              : panel === 'board'
                ? DUDU_ADE_COPY.boardTab
                : null}
          </span>
          {/* Window drag handle for the empty header space. */}
          <div
            className="h-full flex-1"
            style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
          />
          {whole ? <GuideBookButton /> : null}
          <Button
            size="xs"
            data-guide="give-work"
            title="할 일을 적고 맡깁니다 (⌘N)"
            onClick={() => useCommandBar.getState().openBar()}
          >
            <Sparkles />
            일 맡기기
          </Button>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={DUDU_ADE_COPY.close}
            title={DUDU_ADE_COPY.close}
            onClick={closePanel}
          >
            <X />
          </Button>
        </div>
        <div className="min-h-0 flex-1">
          {panel === 'board' ? (
            <InfiniteBoard key={boardHostId ?? 'local'} />
          ) : panel === 'agents' ? (
            <AgentsPanel />
          ) : panel === 'voice' ? (
            <VoicePanel />
          ) : (
            <BrainPanel />
          )}
        </div>
      </div>
    </>
  )
}
