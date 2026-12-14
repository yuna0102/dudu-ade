import { useEffect, useState } from 'react'
import { Copy, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import type { CodeFileRead } from '../../../../shared/dudu-ade-code-board'

const POLL_MS = 3_000
const DENIED: Record<Exclude<CodeFileRead['status'], 'ok'>, string> = {
  denied: '이 파일은 열 수 없습니다. 열려 있는 프로젝트 안의 파일이나 직접 고른 파일만 보입니다.',
  missing: '파일을 찾지 못했습니다',
  'too-large': '1MB가 넘는 파일은 카드로 보지 않습니다'
}

/** Asks for a code file and adds it as a read-only card. */
export async function pickCodeCard(
  add: (kind: 'code', note: { filePath: string }) => unknown
): Promise<void> {
  const filePath = await window.api.shell.duduAdePickCodeFile?.()
  if (filePath) {
    add('code', { filePath })
  }
}

/** Read-only text of a code file with line numbers and a copy button; follows the file as it changes. */
// Long files stay responsive: only the first lines are drawn.
const SHOWN_LINES = 3000

export function CodeFileBody({ filePath }: { filePath: string }): React.JSX.Element {
  const [read, setRead] = useState<CodeFileRead | null>(null)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!filePath) {
      return
    }
    let cancelled = false
    let mtime = -1
    let busy = false
    const load = (): void => {
      if (busy || document.visibilityState === 'hidden') {
        return
      }
      busy = true
      void window.api.shell
        .duduAdeReadCodeFile?.(filePath)
        .then((next) => {
          if (cancelled) {
            return
          }
          if (next.status !== 'ok' || next.mtime !== mtime) {
            mtime = next.status === 'ok' ? next.mtime : -1
            setRead(next)
          }
        })
        .catch(() => !cancelled && setRead({ status: 'missing' }))
        .finally(() => {
          busy = false
        })
    }
    load()
    const interval = setInterval(load, POLL_MS)
    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [filePath, tick])
  const copy = (): void => {
    if (read?.status === 'ok') {
      void navigator.clipboard
        .writeText(read.content)
        .then(() => toast('복사했습니다'))
        .catch(() => toast('복사하지 못했습니다'))
    }
  }
  return (
    <div className="flex h-full min-h-0 flex-col text-xs">
      <div className="flex shrink-0 items-center gap-1 border-b border-border px-2 py-1">
        <span
          className="min-w-0 flex-1 truncate font-mono text-2xs text-muted-foreground"
          title={filePath}
        >
          {filePath || '파일 없음'}
        </span>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="다시 읽기"
          title="다시 읽기"
          onClick={() => setTick((t) => t + 1)}
        >
          <RefreshCw />
        </Button>
        <Button size="xs" onClick={copy} disabled={read?.status !== 'ok'}>
          <Copy />
          복사
        </Button>
      </div>
      {!read ? (
        <div className="p-3 text-muted-foreground">불러오는 중</div>
      ) : read.status !== 'ok' ? (
        <div className="p-3 text-muted-foreground">{DENIED[read.status]}</div>
      ) : (
        <pre className="scrollbar-sleek min-h-0 flex-1 overflow-auto p-2 font-mono text-[11px] leading-relaxed select-text">
          {read.content
            .split('\n')
            .slice(0, SHOWN_LINES)
            .map((line, index) => (
              <div key={index} className="flex">
                <span className="w-9 shrink-0 pr-3 text-right text-muted-foreground/50 select-none">
                  {index + 1}
                </span>
                <span className="whitespace-pre">{line || ' '}</span>
              </div>
            ))}
          {read.content.split('\n').length > SHOWN_LINES ? (
            <div className="pt-2 text-muted-foreground select-none">
              {`앞 ${SHOWN_LINES}줄만 보여 줍니다. 복사하면 파일 전체가 복사됩니다.`}
            </div>
          ) : null}
        </pre>
      )}
    </div>
  )
}
