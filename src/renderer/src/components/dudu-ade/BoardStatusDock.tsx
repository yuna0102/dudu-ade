import { useEffect, useRef, useState } from 'react'
import {
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  type LucideIcon,
  Bell,
  BellDot,
  Clock,
  LoaderCircle
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { formatRelativeKo, useNowEveryMinute } from './asset-time-label'
import { agentBucket } from './board-agent-labels'
import { useBoardLive } from './board-live'
import { ModelBadge } from './BoardAgentBadges'
import type { MissionMapGroup, MissionMapItem } from './BoardMissionMap'
import type { DecisionItem } from './decision-items'
import { DecisionsPanel } from './DecisionsPanel'
import { useDuduAdeStore } from './dudu-ade-store'
import { useDismissed } from './inbox-dismissed'
import { SessionsPanel } from './SessionsPanel'
import { useInboxItems } from './use-inbox-items'
import { useSavedState } from './use-saved-state'

/** Board width below which the dock no longer sits beside the cards. */
const NARROW = 820

type SectionId = 'decide' | 'check' | 'working' | 'waiting'

const SECTIONS: { id: SectionId; label: string; icon: LucideIcon; tone: string; empty: string }[] =
  [
    {
      id: 'decide',
      label: '결정 필요',
      icon: Bell,
      tone: 'text-orange-600 dark:text-orange-300',
      empty: '지금 답을 기다리는 창이 없습니다'
    },
    {
      id: 'check',
      label: '확인 필요',
      icon: BellDot,
      tone: 'text-[#6E48E5] dark:text-primary',
      empty: '확인할 결과가 없습니다'
    },
    {
      id: 'working',
      label: '작업 중',
      icon: LoaderCircle,
      tone: 'text-sky-700 dark:text-sky-300',
      empty: '작업 중인 창이 없습니다'
    },
    {
      id: 'waiting',
      label: '대기',
      icon: Clock,
      tone: 'text-muted-foreground',
      empty: '대기 중인 창이 없습니다'
    }
  ]

type Row = {
  key: string
  cardKey: string
  title: string
  group: { name: string; color: string } | undefined
  model: MissionMapItem['model']
  since: number | undefined
  reason: string | null
  detail: string | undefined
  /** Set on rows the user can mark as seen. */
  dismissKey: string | null
}

function WindowRow({
  row,
  section,
  now
}: {
  row: Row
  section: SectionId
  now: number
}): React.JSX.Element {
  const focusCard = useDuduAdeStore((s) => s.focusCard)
  const dismiss = useDismissed((s) => s.dismiss)
  const { dismissKey } = row
  return (
    <li className="group relative">
      <button
        type="button"
        onClick={() => focusCard(row.cardKey)}
        title="이 창으로 이동"
        className={cn(
          'flex w-full min-w-0 flex-col gap-1 rounded-md border px-2.5 py-2 text-left hover:bg-muted/60',
          section === 'decide'
            ? 'border-orange-500/50 bg-orange-500/10'
            : section === 'check'
              ? 'border-border bg-background'
              : 'border-transparent py-1.5'
        )}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          {row.group ? (
            <span
              className="size-2 shrink-0 rounded-full"
              style={{ background: row.group.color }}
              title={row.group.name}
            />
          ) : null}
          <span className="min-w-0 flex-1 truncate text-xs font-medium">{row.title}</span>
          <ModelBadge model={row.model} />
          {row.since ? (
            <span className="shrink-0 text-2xs text-muted-foreground">
              {formatRelativeKo(row.since, now)}
            </span>
          ) : null}
        </span>
        {row.reason ? (
          <span
            className={cn(
              'pr-5 text-2xs break-words',
              section === 'check' ? 'text-foreground' : 'text-muted-foreground'
            )}
          >
            {row.reason}
          </span>
        ) : null}
        {row.detail ? (
          <span
            className={cn(
              'break-words text-2xs',
              section === 'decide'
                ? 'line-clamp-4 text-foreground'
                : 'line-clamp-2 text-muted-foreground'
            )}
          >
            {row.detail}
          </span>
        ) : null}
      </button>
      {dismissKey ? (
        <Button
          variant="ghost"
          size="icon-xs"
          className="absolute right-1 bottom-1 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
          aria-label={`${row.title} 확인함`}
          title="확인했습니다. 목록에서 뺍니다"
          onClick={() => dismiss(dismissKey)}
        >
          <Check />
        </Button>
      ) : null}
    </li>
  )
}

/** Right side of the board: what waits on the user first, then what is running and what is idle. */
export function BoardStatusDock({ groups }: { groups: MissionMapGroup[] }): React.JSX.Element {
  const [open, setOpen] = useSavedState('status-dock-open', true)
  // Beside open sidebars the board gets too thin to work on, so there the dock is a strip that opens over it.
  const [narrow, setNarrow] = useState(false)
  const [peek, setPeek] = useState(false)
  const focused = useDuduAdeStore((s) => s.focusRequest)
  useEffect(() => setPeek(false), [focused])
  const strip = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    const board = (panel.current ?? strip.current)?.parentElement
    if (!board) {
      return
    }
    const observer = new ResizeObserver(() =>
      setNarrow(board.clientWidth > 0 && board.clientWidth < NARROW)
    )
    observer.observe(board)
    return () => observer.disconnect()
  }, [])
  const [waitingOpen, setWaitingOpen] = useSavedState('status-dock-waiting', false)
  const [only, setOnly] = useState<SectionId | null>(null)
  const [tab, setTab] = useSavedState<string>('status-dock-tab', 'status')
  const items = useInboxItems()
  const { meta } = useBoardLive()
  const boardId = useDuduAdeStore((s) => s.board.id)
  const now = useNowEveryMinute()

  const windows = new Map(
    groups.flatMap((group) => group.items.map((item) => [item.key, { item, group }] as const))
  )
  const fromItem = (item: DecisionItem): Row => {
    const found = windows.get(item.cardKey)
    return {
      key: item.key,
      cardKey: item.cardKey,
      title: found?.item.title ?? '창',
      group: found?.group,
      model: found?.item.model,
      since: item.detail === undefined ? undefined : meta.get(item.cardKey)?.since,
      reason: item.reason,
      detail: item.detail,
      dismissKey: `${boardId}:${item.key}`
    }
  }
  const fromWindow = (key: string): Row => {
    const { item, group } = windows.get(key)!
    const info = meta.get(key)
    return {
      key,
      cardKey: key,
      title: item.title,
      group,
      model: item.model,
      since: info?.since,
      reason: null,
      detail: info?.note,
      dismissKey: null
    }
  }
  const asked = new Set(items.map((item) => item.cardKey))
  const keys = [...windows.keys()]
  const working = keys.filter((key) => agentBucket(windows.get(key)!.item.status) === 'working')
  const rows: Record<SectionId, Row[]> = {
    decide: items.filter((item) => item.level === 'high').map(fromItem),
    check: items.filter((item) => item.level !== 'high').map(fromItem),
    working: working.map(fromWindow),
    waiting: keys.filter((key) => !working.includes(key) && !asked.has(key)).map(fromWindow)
  }
  const count = (id: SectionId): number => rows[id].length

  const expanded = narrow ? peek : open
  const setExpanded = narrow ? setPeek : setOpen
  if (!expanded) {
    return (
      <button
        ref={strip}
        type="button"
        className="flex w-12 shrink-0 flex-col items-center gap-3 border-l border-border bg-card py-3 hover:bg-muted/40"
        onClick={() => setExpanded(true)}
        aria-label={`현황판 열기: ${SECTIONS.map(({ id, label }) => `${label} ${count(id)}`).join(', ')}`}
        title="현황판 열기"
      >
        <ChevronsLeft className="size-4 text-muted-foreground" />
        {SECTIONS.map(({ id, label, icon: Icon, tone }) => (
          <span
            key={id}
            title={label}
            className={cn(
              'flex flex-col items-center gap-0.5 text-sm font-semibold tabular-nums',
              count(id) > 0 ? tone : 'text-muted-foreground/50'
            )}
          >
            <Icon className="size-4" />
            {count(id)}
          </span>
        ))}
      </button>
    )
  }

  return (
    <aside
      ref={panel}
      aria-label="현황판"
      className={cn(
        'flex w-80 shrink-0 flex-col border-l border-border bg-card',
        narrow && 'absolute inset-y-0 right-0 z-40 shadow-floating'
      )}
    >
      <div className="flex h-9 shrink-0 items-center gap-2 border-b border-border px-3">
        <div role="tablist" className="flex gap-1">
          {[
            ['status', '현황판', 0] as const,
            ['cards', '결정', count('decide')] as const,
            ['sessions', '세션', 0] as const
          ].map(([id, label, n]) => (
            <Button
              key={id}
              role="tab"
              aria-selected={tab === id}
              variant={tab === id ? 'secondary' : 'ghost'}
              size="xs"
              onClick={() => setTab(id)}
            >
              {label}
              {n > 0 ? <span className="text-muted-foreground tabular-nums">{n}</span> : null}
            </Button>
          ))}
        </div>
        <div className="flex-1" />
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="현황판 접기"
          title="현황판 접기"
          onClick={() => setExpanded(false)}
        >
          <ChevronsRight />
        </Button>
      </div>
      {tab === 'cards' ? (
        <DecisionsPanel />
      ) : tab === 'sessions' ? (
        <SessionsPanel />
      ) : (
        <>
          <div className="grid shrink-0 grid-cols-4 gap-1 border-b border-border p-2">
            {SECTIONS.map(({ id, label, tone }) => (
              <button
                key={id}
                type="button"
                aria-pressed={only === id}
                title={only === id ? '모두 보기' : `${label}만 보기`}
                onClick={() => setOnly(only === id ? null : id)}
                className={cn(
                  'flex flex-col items-center rounded-md py-1.5 hover:bg-muted/60',
                  only === id && 'bg-muted',
                  id === 'decide' && count(id) > 0 && only !== id && 'bg-orange-500/15'
                )}
              >
                <span
                  className={cn(
                    'text-xl leading-6 font-semibold tabular-nums',
                    count(id) > 0 ? tone : 'text-muted-foreground/60'
                  )}
                >
                  {count(id)}
                </span>
                <span className="text-2xs text-muted-foreground">{label}</span>
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto scrollbar-sleek p-2">
            {SECTIONS.filter(({ id }) => only === null || only === id).map(
              ({ id, label, icon: Icon, tone, empty }) => {
                const folded = id === 'waiting' && !waitingOpen && only !== id
                const heading = (
                  <>
                    <Icon className={cn('size-3.5', count(id) > 0 && tone)} />
                    {label}
                    <span className="font-normal text-muted-foreground">{count(id)}</span>
                  </>
                )
                return (
                  <section key={id} aria-label={label} className="mb-4">
                    {id === 'waiting' && only !== id ? (
                      <button
                        type="button"
                        aria-expanded={!folded}
                        onClick={() => setWaitingOpen(!waitingOpen)}
                        className="mb-1.5 flex w-full items-center gap-1.5 px-0.5 text-xs font-semibold"
                      >
                        {heading}
                        <span className="flex-1" />
                        {folded ? (
                          <ChevronRight className="size-3.5" />
                        ) : (
                          <ChevronDown className="size-3.5" />
                        )}
                      </button>
                    ) : (
                      <h3 className="mb-1.5 flex items-center gap-1.5 px-0.5 text-xs font-semibold">
                        {heading}
                      </h3>
                    )}
                    {folded ? null : rows[id].length > 0 ? (
                      <ul className={cn('flex flex-col', id !== 'waiting' && 'gap-1.5')}>
                        {rows[id].map((row) => (
                          <WindowRow key={row.key} row={row} section={id} now={now} />
                        ))}
                      </ul>
                    ) : (
                      <p className="px-0.5 text-2xs text-muted-foreground">{empty}</p>
                    )}
                  </section>
                )
              }
            )}
          </div>
        </>
      )}
    </aside>
  )
}
