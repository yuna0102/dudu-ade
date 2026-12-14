import { Gauge } from 'lucide-react'
import { cn } from '@/lib/utils'
import { scoreTone, type InstructionScore } from './instruction-score'

/** The score of the open instruction file with what lowered it; shown under the header, refreshed by the reload icon. */
export function InstructionScorePanel({
  result,
  updatedAt
}: {
  result: InstructionScore
  updatedAt?: number
}): React.JSX.Element {
  return (
    <div className="flex flex-col gap-1.5 border-b border-border bg-muted/20 px-4 py-2 text-xs">
      <div className="flex items-center gap-2">
        <Gauge className="size-3.5 text-muted-foreground" />
        <span className="font-medium">지침 점수</span>
        <span
          className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', scoreTone(result.score))}
        >
          {result.score}
        </span>
        <span className="text-2xs text-muted-foreground">{`약 ${result.tokens.toLocaleString()} 토큰, 매 턴 읽힘`}</span>
        {updatedAt ? (
          <span className="ml-auto text-2xs text-muted-foreground">{`최근 수정 ${new Date(updatedAt).toLocaleString('ko-KR')}`}</span>
        ) : null}
      </div>
      {result.issues.length === 0 ? (
        <div className="text-2xs text-muted-foreground">가볍고 정리된 지침입니다</div>
      ) : (
        <ul className="flex flex-col gap-0.5 text-2xs">
          {result.issues.map((issue) => (
            <li key={issue.label} className="flex gap-2">
              <span className="w-8 shrink-0 text-right text-red-300">{`-${issue.penalty}`}</span>
              <span className="shrink-0 font-medium">{issue.label}</span>
              <span className="min-w-0 text-muted-foreground">{issue.hint}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
