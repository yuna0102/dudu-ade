import {
  Check,
  File,
  FileCode,
  FileText,
  Film,
  Globe,
  Image,
  Pause,
  Sparkles,
  SquareTerminal
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { NodeOutput, OutputKind } from './node-outputs'
import type { RelayNode } from './relay'
import type { NodeUsage } from './relay-usage'

/** Agent colors: Claude warm, Gemini blue, Codex green, Grok gray, so the same model reads the same everywhere. */
export const TONE: Record<string, string> = {
  claude: 'border-orange-400/70 text-orange-300',
  antigravity: 'border-sky-400/70 text-sky-300',
  codex: 'border-emerald-400/70 text-emerald-300',
  grok: 'border-zinc-400/70 text-zinc-300'
}

export const OUTPUT_ICON: Record<OutputKind, { icon: LucideIcon; tone: string; label: string }> = {
  markdown: { icon: FileText, tone: 'text-sky-300', label: '문서' },
  code: { icon: FileCode, tone: 'text-amber-300', label: '코드' },
  html: { icon: Globe, tone: 'text-emerald-300', label: '웹 페이지' },
  image: { icon: Image, tone: 'text-pink-300', label: '이미지' },
  pdf: { icon: File, tone: 'text-red-300', label: 'PDF' },
  video: { icon: Film, tone: 'text-violet-300', label: '영상' },
  'artifact-link': { icon: Sparkles, tone: 'text-primary', label: '아티팩트' }
}

/** Working mark: a small dot with a soft pulse, quieter than a spinner. */
export function LiveDot(): React.JSX.Element {
  return (
    <span className="relative flex size-2 shrink-0">
      <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-50" />
      <span className="relative inline-flex size-2 rounded-full bg-primary" />
    </span>
  )
}

const STATE_TONE: Record<string, string> = {
  running: 'text-violet-300',
  seen: 'text-violet-300',
  done: 'text-emerald-300',
  waiting: 'text-amber-300'
}

/** What a node card shows; the flow places it and handles drag, links and selection. */
export type NodeCardView = {
  node: RelayNode
  Icon: LucideIcon
  tone: string
  model: string
  terminalName?: string
  status: string
  outputs: NodeOutput[]
  /** Its AI's account usage, when the app knows it. */
  usage?: NodeUsage | null
  /** Roles of other nodes that edited the same files. */
  conflicts?: string[]
}

/**
 * One node: its role, model and terminal, a one-line status, a button to jump to the terminal on the board, and
 * its outputs as small icons along the bottom edge (code opens in the editor, the rest in the app).
 */
export function RelayNodeCard({
  view,
  onJump,
  onOutput,
  onMoreOutputs,
  onPort
}: {
  view: NodeCardView
  onJump?: () => void
  onOutput: (output: NodeOutput) => void
  onMoreOutputs: () => void
  onPort: (event: React.PointerEvent) => void
}): React.JSX.Element {
  const { node, Icon } = view
  const stop = (event: React.PointerEvent): void => event.stopPropagation()
  return (
    <>
      <span
        className={cn(
          'flex size-7 shrink-0 items-center justify-center rounded-lg bg-muted',
          view.tone
        )}
      >
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1">
          <span className="truncate text-xs font-semibold text-foreground">{node.role}</span>
          {node.conductor && (
            <span className="shrink-0 rounded bg-primary/15 px-1 text-[9px] text-primary">
              헤드
            </span>
          )}
        </span>
        <span className="block truncate text-2xs text-muted-foreground">{view.model}</span>
        <span className="block truncate text-2xs text-primary">
          {view.terminalName ? `${view.terminalName} 터미널` : '터미널 연결 안 됨'}
        </span>
        <span
          className={cn(
            'block truncate text-2xs text-muted-foreground',
            node.state && STATE_TONE[node.state]
          )}
        >
          {view.status}
        </span>
      </span>
      {view.usage && (
        <span
          className="absolute right-3 bottom-1 left-11 h-[3px] overflow-hidden rounded-full bg-muted"
          title={`사용 한도 ${view.usage.percent}%${view.usage.reset ? `, ${view.usage.reset} 초기화` : ''}`}
        >
          <span
            className={cn(
              'block h-full',
              view.usage.percent >= 100 ? 'bg-muted-foreground' : 'bg-primary'
            )}
            style={{ width: `${view.usage.percent}%` }}
          />
        </span>
      )}
      {onJump && (
        <button
          type="button"
          onPointerDown={stop}
          onClick={(event) => {
            event.stopPropagation()
            onJump()
          }}
          title={`${view.terminalName} 터미널로 이동`}
          aria-label="터미널로 이동"
          className="absolute top-1.5 right-1.5 flex size-5 items-center justify-center rounded-md border border-border bg-muted text-muted-foreground hover:border-primary hover:text-foreground"
        >
          <SquareTerminal className="size-3" />
        </button>
      )}
      {!!view.conflicts?.length && (
        <span
          className="absolute -top-2 left-3 rounded-full border border-primary bg-background px-1.5 text-[9px] text-primary"
          title={`${view.conflicts.join(', ')} 노드와 같은 파일을 고쳤습니다. 합칠 때 겹칠 수 있습니다`}
        >
          파일 겹침
        </span>
      )}
      {node.state && (
        <span
          className="absolute -top-2 right-9 flex size-4 items-center justify-center rounded-full border border-border bg-background"
          title={
            node.state === 'done' ? '끝남' : node.state === 'waiting' ? '확인 대기' : '진행 중'
          }
        >
          {node.state === 'done' && <Check className="size-2.5 text-primary" />}
          {node.state === 'waiting' && <Pause className="size-2.5 text-muted-foreground" />}
          {(node.state === 'running' || node.state === 'seen') && <LiveDot />}
        </span>
      )}
      {view.outputs.length > 0 && (
        <span className="absolute -bottom-2.5 left-11 flex gap-1">
          {view.outputs.slice(0, 3).map((output) => {
            const meta = OUTPUT_ICON[output.kind]
            return (
              <button
                key={output.id}
                type="button"
                onPointerDown={stop}
                onClick={(event) => {
                  event.stopPropagation()
                  onOutput(output)
                }}
                title={`${output.name} 열기${output.kind === 'code' ? ' (편집기)' : ''}`}
                className="flex h-5 min-w-5 items-center justify-center rounded-md border border-border bg-background px-1 shadow-sm hover:border-primary"
              >
                <meta.icon className={cn('size-3', meta.tone)} />
              </button>
            )
          })}
          {view.outputs.length > 3 && (
            <button
              type="button"
              onPointerDown={stop}
              onClick={(event) => {
                event.stopPropagation()
                onMoreOutputs()
              }}
              title="산출물 모두 보기"
              className="flex h-5 items-center rounded-md border border-border bg-background px-1 text-[9px] text-muted-foreground shadow-sm hover:border-primary"
            >
              +{view.outputs.length - 3}
            </button>
          )}
        </span>
      )}
      <span
        onPointerDown={(event) => {
          event.stopPropagation()
          onPort(event)
        }}
        title="끌어서 다른 노드에 놓으면 연결선이 생깁니다"
        className="absolute top-1/2 -right-[7px] size-3 -translate-y-1/2 cursor-crosshair rounded-full border-2 border-current bg-background"
      />
    </>
  )
}
