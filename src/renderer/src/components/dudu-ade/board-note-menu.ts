import {
  StickyNote,
  Type,
  CheckSquare,
  Columns3,
  Globe,
  GitBranch,
  GitGraph,
  Share2,
  Bell,
  Plug,
  Image as ImageIcon
} from 'lucide-react'
import type { BoardNoteKind } from './board-layout-state'

/** Cards the board's add menu offers. */
export const NOTE_MENU: { kind: BoardNoteKind; label: string; icon: typeof StickyNote }[] = [
  { kind: 'sticky', label: '스티커 메모', icon: StickyNote },
  { kind: 'text', label: '텍스트', icon: Type },
  { kind: 'checklist', label: '체크리스트', icon: CheckSquare },
  { kind: 'kanban', label: '칸반', icon: Columns3 },
  { kind: 'web', label: '웹 타일 (localhost, Figma 주소)', icon: Globe },
  { kind: 'git', label: 'Git 상태 카드', icon: GitBranch },
  { kind: 'gitgraph', label: 'Git 흐름 (브랜치 그래프)', icon: GitGraph },
  { kind: 'shared', label: '공유 지침 (AGENTS.md 연결)', icon: Share2 },
  { kind: 'decisions', label: '결정 대기 (나를 기다리는 창)', icon: Bell },
  { kind: 'image', label: '이미지 (시안, 스크린샷)', icon: ImageIcon },
  { kind: 'tools', label: '외부 툴 상태 (GitHub PR, Figma, Chrome, Linear)', icon: Plug }
]
