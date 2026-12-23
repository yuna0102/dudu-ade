import { Check, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

/** How a spoken request was understood, filled in from left to right. */
export type VoiceTrace = {
  language: string | null
  /** What it was taken to mean. */
  meaning: string | null
  /** Who takes it. */
  place: string | null
  end: 'open' | 'ask' | 'done' | 'stop'
}

const ENDS = { open: '', ask: '답을 기다립니다', done: '끝났습니다', stop: '하지 않았습니다' }

/** Heard, understood, placed, carried out: shown while it happens, so a misheard request is caught early. */
export function VoiceSteps({
  listening,
  language,
  trace
}: {
  listening: boolean
  /** Language of the words coming in right now. */
  language: string | null
  trace: VoiceTrace | null
}): React.JSX.Element | null {
  if (!listening && !trace) {
    return null
  }
  const now = listening ? null : trace
  const steps = [
    {
      name: '듣기',
      value: listening ? (language ?? '언어 확인 중') : (now?.language ?? '글로 입력')
    },
    { name: '이해하기', value: now?.meaning ?? '' },
    { name: '맡을 곳 찾기', value: now?.place ?? '' },
    { name: '실행', value: now ? ENDS[now.end] : '' }
  ]
  // The last step is still the user's to answer while it asks.
  const waiting = !now ? 0 : now.end === 'ask' ? 3 : steps.findIndex((step) => !step.value)
  return (
    <ol
      aria-label="요청을 이해하는 과정"
      className="grid w-full max-w-3xl grid-cols-4 rounded-2xl border border-border bg-card/85 px-5 py-4 text-left backdrop-blur-md"
    >
      {steps.map(({ name, value }, index) => {
        const active = index === waiting && now?.end !== 'stop'
        const passed = value !== '' && !active
        return (
          <li key={name} className="relative min-w-0 pr-3">
            {index > 0 ? (
              <span
                aria-hidden
                className={cn(
                  'absolute top-2.5 right-full mr-0 h-px w-[calc(100%-1.75rem)] transition-colors duration-500',
                  passed || active ? 'bg-ring' : 'bg-border'
                )}
              />
            ) : null}
            <span
              className={cn(
                'grid size-5 place-items-center rounded-full border transition-colors duration-500',
                passed
                  ? 'border-ring bg-ring text-background'
                  : active
                    ? 'border-ring text-ring'
                    : 'border-border'
              )}
              style={{ transitionDelay: `${index * 160}ms` }}
            >
              {passed ? (
                <Check className="size-3" />
              ) : active ? (
                <Loader2 className="size-3 animate-spin motion-reduce:animate-none" />
              ) : null}
            </span>
            <span className="mt-1.5 block text-xs text-muted-foreground">{name}</span>
            <span
              key={value}
              title={value}
              className="line-clamp-2 min-h-5 animate-in text-sm leading-snug font-medium fade-in duration-500 fill-mode-both"
              style={{ animationDelay: `${index * 160}ms` }}
            >
              {value}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
