import { useEffect, useRef, useState } from 'react'
import { BookOpen, Check, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { DUDU_ADE_VERSION } from './dudu-ade-version'
import { useDuduAdeStore } from './dudu-ade-store'
import { CHAPTERS } from './guide-chapters'
import { useGuide } from './guide-store'
import { MacSetupDialog } from './MacSetupDialog'
import { useMacSetup } from './mac-setup-store'

const CARD = { w: 340, h: 210 }
const GAP = 14
const ROOM = 8

type Box = { x: number; y: number; w: number; h: number }

const shownElement = (selector: string): Element | null =>
  [...document.querySelectorAll(selector)].find((element) => {
    const { width, height, right, bottom, left, top } = element.getBoundingClientRect()
    return (
      width > 0 &&
      height > 0 &&
      right > 0 &&
      bottom > 0 &&
      left < window.innerWidth &&
      top < window.innerHeight
    )
  }) ?? null

/** Follows an element while the screen around it still settles; null while it is not on screen. */
function useBoxOf(selector: string | undefined, step: string): Box | null {
  const [box, setBox] = useState<Box | null>(null)
  useEffect(() => {
    setBox(null)
    if (!selector) {
      return
    }
    const look = (): void => {
      const rect = shownElement(selector)?.getBoundingClientRect()
      setBox((before) => {
        if (!rect) {
          return null
        }
        const next = { x: rect.left, y: rect.top, w: rect.width, h: rect.height }
        return before && (['x', 'y', 'w', 'h'] as const).every((k) => before[k] === next[k])
          ? before
          : next
      })
    }
    look()
    const timer = setInterval(look, 200)
    return () => clearInterval(timer)
  }, [selector, step])
  return box
}

/** Beside the element, on the side with the most room; in the middle without one. */
export function cardPlace(
  box: Box | null,
  view: { w: number; h: number }
): { left: number; top: number } {
  const keep = (value: number, max: number): number => Math.max(ROOM, Math.min(max - ROOM, value))
  if (!box) {
    return { left: (view.w - CARD.w) / 2, top: (view.h - CARD.h) / 2 }
  }
  const sides = [
    { room: view.h - box.y - box.h - CARD.h, left: box.x, top: box.y + box.h + GAP },
    { room: box.y - CARD.h, left: box.x, top: box.y - CARD.h - GAP },
    { room: view.w - box.x - box.w - CARD.w, left: box.x + box.w + GAP, top: box.y },
    { room: box.x - CARD.w, left: box.x - CARD.w - GAP, top: box.y }
  ]
  const fits = sides.find((side) => side.room > GAP * 2)
  const { left, top } = fits ?? {
    left: box.x + (box.w - CARD.w) / 2,
    top: box.y + (box.h - CARD.h) / 2
  }
  return { left: keep(left, view.w - CARD.w), top: keep(top, view.h - CARD.h) }
}

function Tour(): React.JSX.Element | null {
  const at = useGuide((s) => s.at)
  const { go, leave, start } = useGuide.getState()
  const chapter = CHAPTERS.find((entry) => entry.id === at?.chapter)
  const step = at ? chapter?.steps[at.step] : undefined
  const name = at ? `${at.chapter}/${at.step}` : ''
  const box = useBoxOf(step?.at, name)
  const next = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!step) {
      return
    }
    if (step.panel === 'agents') {
      useDuduAdeStore.getState().openAgents('dashboard')
    } else if (step.panel) {
      useDuduAdeStore.getState().openPanel(step.panel)
    }
    const timers = step.press?.map((selector, index) =>
      setTimeout(
        () => (document.querySelector(selector) as HTMLElement | null)?.click(),
        250 * (index + 1)
      )
    )
    next.current?.focus()
    return () => timers?.forEach(clearTimeout)
  }, [step])
  const total = chapter?.steps.length ?? 0
  const index = at?.step ?? 0
  const last = index === total - 1
  if (!chapter || !step) {
    return null
  }
  const place = cardPlace(box, { w: window.innerWidth, h: window.innerHeight })
  return (
    <div className="pointer-events-none fixed inset-0 z-[90]">
      <div
        aria-hidden
        className={cn(
          'absolute rounded-xl transition-all duration-300 motion-reduce:transition-none',
          box && 'outline-2 outline-offset-0 outline-ring'
        )}
        style={{
          left: (box?.x ?? window.innerWidth / 2) - (box ? 5 : 0),
          top: (box?.y ?? window.innerHeight / 2) - (box ? 5 : 0),
          width: box ? box.w + 10 : 0,
          height: box ? box.h + 10 : 0,
          boxShadow: '0 0 0 9999px rgb(0 0 0 / 0.58)'
        }}
      />
      <div
        role="dialog"
        aria-label={`${chapter.title} 안내`}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation()
            leave()
          } else if (event.key === 'ArrowRight' && !last) {
            go(index + 1)
          } else if (event.key === 'ArrowLeft' && index > 0) {
            go(index - 1)
          }
        }}
        className="pointer-events-auto absolute flex flex-col gap-2 rounded-2xl border border-border bg-popover p-4 text-popover-foreground shadow-floating transition-all duration-300 break-keep motion-reduce:transition-none"
        style={{ ...place, width: CARD.w, minHeight: 150 }}
      >
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <chapter.icon className="size-4" />
          {chapter.title}
          <span className="tabular-nums">
            {index + 1}/{total}
          </span>
          <Button
            variant="ghost"
            size="icon-xs"
            className="ml-auto"
            aria-label="안내 닫기"
            title="안내 닫기"
            onClick={leave}
          >
            <X />
          </Button>
        </div>
        <h3 className="text-base font-semibold" aria-live="polite">
          {step.title}
        </h3>
        <p className="text-sm leading-relaxed text-muted-foreground">{step.text}</p>
        <div className="mt-auto flex items-center justify-end gap-2 pt-2">
          {index > 0 ? (
            <Button variant="ghost" size="sm" onClick={() => go(index - 1)}>
              이전
            </Button>
          ) : null}
          {last && chapter.id !== 'start' ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                leave()
                const following = CHAPTERS[CHAPTERS.indexOf(chapter) + 1]
                if (following) {
                  start(following.id)
                } else {
                  useGuide.getState().openBook()
                }
              }}
            >
              {CHAPTERS.at(-1) === chapter ? '목록 보기' : '다음 메뉴 보기'}
            </Button>
          ) : null}
          <Button ref={next} size="sm" onClick={() => (last ? leave() : go(index + 1))}>
            {last ? '마치기' : '다음'}
          </Button>
        </div>
      </div>
    </div>
  )
}

function Book(): React.JSX.Element {
  const open = useGuide((s) => s.bookOpen)
  const read = useGuide((s) => s.read)
  const { closeBook, start } = useGuide.getState()
  return (
    <Dialog open={open} onOpenChange={(next) => !next && closeBook()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>사용 안내</DialogTitle>
          <DialogDescription>
            {`보고 싶은 메뉴를 고르면 화면에서 하나씩 짚어 줍니다. 지금 버전은 ${DUDU_ADE_VERSION}입니다`}
          </DialogDescription>
        </DialogHeader>
        <ul className="grid gap-2 sm:grid-cols-2">
          {CHAPTERS.map(({ id, icon: Icon, title, about, steps }) => (
            <li key={id}>
              <button
                type="button"
                onClick={() => start(id)}
                className="flex w-full items-center gap-3 rounded-xl border border-border p-3 text-left hover:bg-accent"
              >
                <Icon className="size-5 shrink-0 text-ring" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{title}</span>
                  <span className="block truncate text-xs text-muted-foreground">{about}</span>
                </span>
                {read.includes(id) ? (
                  <Check aria-label="봤습니다" className="size-4 text-status-success" />
                ) : (
                  <span className="shrink-0 text-xs text-muted-foreground">{steps.length}단계</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  )
}

/** The guide itself; mounted once above every screen. */
export function GuideLayer(): React.JSX.Element {
  // The first tour waits until the Mac is set up.
  const settingUp = useMacSetup((s) => s.open)
  return (
    <>
      <MacSetupDialog />
      {settingUp ? null : <Tour />}
      <Book />
    </>
  )
}

export function GuideBookButton({ className }: { className?: string }): React.JSX.Element {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      data-guide="book"
      aria-label="사용 안내"
      title="사용 안내"
      onPointerDown={(event) => event.stopPropagation()}
      onClick={() => useGuide.getState().openBook()}
      className={className}
    >
      <BookOpen />
    </Button>
  )
}
