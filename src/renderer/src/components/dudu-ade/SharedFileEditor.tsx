import { useEffect, useState } from 'react'
import { Save, Unlink, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import type { SharedInstructionStatus } from '../../../../shared/dudu-ade-shared-instructions'

/** Edit one of AGENTS.md, CLAUDE.md, GEMINI.md in place; a save that would overwrite someone else's change is refused. */
export function SharedFileEditor({
  repo,
  name,
  onClose,
  onStatus
}: {
  repo: string
  name: string
  onClose: () => void
  onStatus: (status: SharedInstructionStatus | null) => void
}): React.JSX.Element {
  const [text, setText] = useState('')
  const [mtime, setMtime] = useState<number | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let cancelled = false
    setMtime(undefined)
    void window.api.shell.duduAdeReadShared?.(repo, name).then((read) => {
      if (!cancelled) {
        setText(read.status === 'ok' ? read.content : '')
        setMtime(read.status === 'ok' ? read.mtime : null)
      }
    })
    return () => {
      cancelled = true
    }
  }, [repo, name])

  const save = (): void => {
    if (mtime === undefined) {
      return
    }
    setBusy(true)
    void window.api.shell
      .duduAdeWriteShared?.({ repo, name, content: text, expectedMtime: mtime })
      .then(async (result) => {
        if (result.status === 'ok') {
          setMtime(result.mtime)
          toast(`${name} 을 저장했습니다`)
          onStatus((await window.api.shell.duduAdeSharedInstructions?.(repo)) ?? null)
        } else {
          toast(
            result.status === 'conflict'
              ? `${name} 이 다른 곳에서 바뀌었습니다. 닫고 다시 열어 주세요`
              : `${name} 을 저장하지 못했습니다`
          )
        }
      })
      .finally(() => setBusy(false))
  }
  const unlink = (): void => {
    void window.api.shell.duduAdeUnlinkShared?.(repo, name).then((status) => {
      onStatus(status ?? null)
      onClose()
    })
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1.5 p-2">
      <div className="flex items-center gap-1.5">
        <span className="font-mono font-semibold">{name}</span>
        {mtime === null && <span className="text-2xs text-muted-foreground">새로 만듭니다</span>}
        <button
          type="button"
          onClick={onClose}
          className="ml-auto rounded p-0.5 text-muted-foreground hover:bg-muted"
          aria-label="닫기"
        >
          <X className="size-3.5" />
        </button>
      </div>
      <textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        onPointerDown={(event) => event.stopPropagation()}
        disabled={mtime === undefined}
        className="min-h-24 flex-1 resize-none rounded-md border border-border bg-transparent p-2 font-mono text-2xs"
        aria-label={`${name} 내용`}
      />
      <div className="flex items-center gap-1.5">
        {name !== 'AGENTS.md' && /^@AGENTS\.md/m.test(text) && (
          <Button size="xs" variant="ghost" onClick={unlink} title="@AGENTS.md 줄만 지웁니다">
            <Unlink />
            공유 연결 끊기
          </Button>
        )}
        <Button size="xs" className="ml-auto" onClick={save} disabled={busy || mtime === undefined}>
          <Save />
          저장
        </Button>
      </div>
    </div>
  )
}
