import { Network } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useDuduAdeStore } from './dudu-ade-store'

/** Cards as they are, or the same windows folded into an agent graph. */
export function BoardViewToggle(): React.JSX.Element {
  const view = useDuduAdeStore((s) => s.boardView)
  const setView = useDuduAdeStore((s) => s.setBoardView)
  return (
    <Button
      variant={view === 'graph' ? 'secondary' : 'ghost'}
      size="xs"
      aria-pressed={view === 'graph'}
      title="창들을 에이전트 그래프로 보기"
      onClick={() => setView(view === 'graph' ? 'canvas' : 'graph')}
    >
      <Network />
      {view === 'graph' ? '캔버스로' : '그래프'}
    </Button>
  )
}
