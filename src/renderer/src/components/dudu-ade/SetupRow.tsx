import { Check, Circle, LoaderCircle } from 'lucide-react'

/** One thing to have ready: a tick once it is, else what to do about it. */
export function SetupRow({
  state,
  title,
  text,
  children
}: {
  state: 'done' | 'todo' | 'busy'
  title: string
  text?: string
  children?: React.ReactNode
}): React.JSX.Element {
  return (
    <li className="flex gap-3 rounded-xl border border-border p-3.5">
      {state === 'done' ? (
        <Check aria-label="준비됨" className="mt-0.5 size-5 shrink-0 text-status-success" />
      ) : state === 'busy' ? (
        <LoaderCircle
          aria-label="확인하는 중"
          className="mt-0.5 size-5 shrink-0 animate-spin text-muted-foreground motion-reduce:animate-none"
        />
      ) : (
        <Circle aria-label="할 일" className="mt-0.5 size-5 shrink-0 text-ring" />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div>
          <p className="text-sm font-semibold">{title}</p>
          {text ? (
            <p className="mt-0.5 text-sm leading-relaxed break-keep text-muted-foreground">
              {text}
            </p>
          ) : null}
        </div>
        {children}
      </div>
    </li>
  )
}
