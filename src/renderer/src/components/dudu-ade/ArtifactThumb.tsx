import { useEffect, useRef, useState } from 'react'
import { Link2, Loader2 } from 'lucide-react'
import { BoardArtifactWebview } from './BoardArtifactWebview'
import { useDuduAdeStore } from './dudu-ade-store'
import { DUDU_ADE_COPY } from './dudu-ade-copy'

/** The id in claude.ai/artifact/<id> or .../public/artifacts/<id>; null for any other address. */
export function artifactIdOf(url: string): string | null {
  const match = /^https:\/\/claude\.ai\/(?:public\/)?artifacts?\/([A-Za-z0-9_-]{6,80})/.exec(url)
  return match?.[1] ?? null
}

// One background page at a time, so a gallery full of links never opens dozens of guests at once.
let queue: Promise<void> = Promise.resolve()
const failed = new Set<string>()

function takeTurn(): Promise<() => void> {
  let release!: () => void
  const turn = new Promise<void>((resolve) => (release = resolve))
  const start = queue.then(() => release)
  queue = queue.then(() => turn)
  return start
}

const CAPTURE_TIMEOUT_MS = 40_000
const MAKING = '미리보기 만드는 중'

/** A saved screenshot of the artifact; made once in a hidden-size live page, then reused. */
export function ArtifactThumb({
  url,
  assetId
}: {
  url: string
  /** Where the page title goes once the hidden page reports it. */
  assetId?: string
}): React.JSX.Element {
  const id = artifactIdOf(url)
  const [src, setSrc] = useState<string | null>(null)
  const [phase, setPhase] = useState<'checking' | 'waiting' | 'capturing' | 'done' | 'failed'>(
    'checking'
  )
  const releaseRef = useRef<(() => void) | null>(null)
  const finish = (): void => {
    releaseRef.current?.()
    releaseRef.current = null
  }

  useEffect(() => {
    if (!id || failed.has(id)) {
      setPhase('failed')
      return
    }
    let cancelled = false
    void window.api.shell.duduAdeArtifactThumb?.(id).then(async (saved) => {
      if (cancelled) {
        return
      }
      if (saved) {
        setSrc(saved)
        setPhase('done')
        return
      }
      setPhase('waiting')
      const release = await takeTurn()
      if (cancelled) {
        release()
        return
      }
      releaseRef.current = release
      setPhase('capturing')
    })
    return () => {
      cancelled = true
      finish()
    }
    // finish only reads a ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  useEffect(() => {
    if (phase !== 'capturing' || !id) {
      return
    }
    const timer = setTimeout(() => {
      failed.add(id)
      setPhase('failed')
    }, CAPTURE_TIMEOUT_MS)
    return () => clearTimeout(timer)
  }, [phase, id])

  // Done or failed lets the next tile take its turn; unmounting does the same in the effect above.
  useEffect(() => {
    if (phase === 'done' || phase === 'failed') {
      finish()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  if (src) {
    return (
      <img src={src} alt="" className="h-full w-full object-cover object-top" draggable={false} />
    )
  }
  return (
    <div className="relative h-full w-full overflow-hidden bg-muted/40">
      {phase === 'capturing' && id ? (
        // Laid out at a desktop width and scaled down, so the screenshot looks like the real page.
        <div
          className="pointer-events-none absolute top-0 left-0 flex"
          style={{
            width: 1024,
            height: 640,
            transform: 'scale(0.25)',
            transformOrigin: 'top left'
          }}
          aria-hidden
        >
          <BoardArtifactWebview
            url={url}
            onTitle={(title) => assetId && useDuduAdeStore.getState().setAssetTitle(assetId, title)}
            onSettled={(contentsId) => {
              void window.api.shell.duduAdeCaptureArtifactThumb?.(contentsId, id).then((shot) => {
                if (shot) {
                  setSrc(shot)
                  setPhase('done')
                } else {
                  failed.add(id)
                  setPhase('failed')
                }
              })
            }}
            onNeedsLogin={() => {
              failed.add(id)
              setPhase('failed')
            }}
          />
        </div>
      ) : null}
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-muted/60 text-muted-foreground">
        {phase === 'waiting' || phase === 'capturing' ? (
          <Loader2 className="size-6 animate-spin" />
        ) : (
          <Link2 className="size-8" strokeWidth={1.5} />
        )}
        <span className="text-2xs">{phase === 'failed' ? DUDU_ADE_COPY.kindLink : MAKING}</span>
      </div>
    </div>
  )
}
