import { Fragment } from 'react'

/** What is being heard or answered, large enough to read from a step away. */
export function VoiceCaption({
  listening,
  ready,
  spoken,
  said
}: {
  listening: boolean
  ready: boolean
  spoken: string
  said: string
}): React.JSX.Element {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none absolute inset-x-0 top-[4%] flex h-[25%] flex-col items-center justify-end gap-3 px-6 text-center break-keep"
    >
      {listening ? (
        <>
          {spoken ? (
            // Three lines at most, the latest kept. A word that is already there stays still; only a new one rises.
            <div className="flex max-h-[3lh] max-w-3xl flex-col justify-end overflow-hidden text-[2rem] leading-snug font-bold tracking-tight">
              <p>
                {spoken.split(/\s+/).map((word, index) => (
                  <Fragment key={index}>
                    {index > 0 ? ' ' : null}
                    <span className="inline-block animate-in duration-300 fade-in slide-in-from-bottom-2 motion-reduce:animate-none">
                      {word}
                    </span>
                  </Fragment>
                ))}
              </p>
            </div>
          ) : (
            <p className="text-lg text-muted-foreground">
              {ready ? '듣고 있습니다. 말씀해 주세요' : '마이크를 준비하고 있습니다'}
            </p>
          )}
        </>
      ) : said ? (
        <>
          {spoken ? <p className="text-sm text-muted-foreground">{`"${spoken}"`}</p> : null}
          <p className="line-clamp-4 max-w-3xl text-2xl leading-snug font-semibold text-balance">
            {said}
          </p>
        </>
      ) : (
        <p className="text-lg text-muted-foreground">
          원하는 작업을 말씀하시면, 최적의 모델을 선정하고 작업 환경을 구축해요.
        </p>
      )}
    </div>
  )
}
