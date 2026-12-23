import { Sparkles, X } from 'lucide-react'
import { Button } from '@/components/ui/button'

export type Answer = { question: string; text: string; ids: string[]; thinking: boolean }

/** What came back for a question, with the files it is based on. */
export function BrainAnswerCard({
  answer,
  files,
  onClose,
  onOpen,
  onUse
}: {
  answer: Answer
  files: readonly { id: string; name: string; folder: string }[]
  onClose: () => void
  onOpen: (id: string) => void
  onUse: () => void
}): React.JSX.Element {
  return (
    <div
      aria-live="polite"
      className="relative max-h-64 overflow-y-auto scrollbar-sleek rounded-2xl border border-border bg-popover/95 p-4 shadow-lg backdrop-blur-xl"
    >
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label="답변 닫기"
        title="답변 닫기"
        className="absolute top-2 right-2"
        onClick={onClose}
      >
        <X />
      </Button>
      <p className="mr-7 text-xs text-muted-foreground">{answer.question}</p>
      <p className="mt-1 text-sm leading-relaxed select-text">
        {answer.thinking ? '찾은 자료를 읽고 있습니다' : answer.text}
      </p>
      {answer.ids.length > 0 ? (
        <div className="mt-3 flex gap-2 overflow-x-auto scrollbar-sleek pb-1">
          {files.map((file) => (
            <button
              key={file.id}
              type="button"
              onClick={() => onOpen(file.id)}
              className="w-44 shrink-0 rounded-xl border border-border bg-secondary px-3 py-2 text-left text-xs hover:border-ring"
            >
              <span className="block truncate font-medium">{file.name}</span>
              <span className="block truncate text-2xs text-muted-foreground">{file.folder}</span>
            </button>
          ))}
        </div>
      ) : null}
      {answer.ids.length > 0 && !answer.thinking ? (
        <Button size="xs" variant="outline" className="mt-2" onClick={onUse}>
          <Sparkles />이 자료들로 일 맡기기
        </Button>
      ) : null}
    </div>
  )
}
