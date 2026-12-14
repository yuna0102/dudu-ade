import {
  Bell,
  CheckSquare,
  Chrome,
  Columns3,
  Figma,
  FileBox,
  FileCode2,
  FileText,
  FolderOpen,
  GitBranch,
  GitGraph,
  Github,
  Globe,
  Image as ImageIcon,
  LayoutList,
  Link2,
  ListTodo,
  Plug,
  Share2,
  StickyNote,
  Type,
  Users,
  Waypoints,
  Workflow,
  type LucideIcon
} from 'lucide-react'
import type { BoardNoteKind } from './board-layout-state'

export type AddAction =
  | { type: 'note'; kind: BoardNoteKind }
  | { type: 'artifact' }
  | { type: 'markdown' }
  | { type: 'code' }
  | { type: 'team' }
  | { type: 'relay' }
  | { type: 'tool'; tool: 'github' | 'figma' | 'chrome' | 'linear' }

export type AddItem = { label: string; icon: LucideIcon; action: AddAction }
export type AddGroup = {
  label: string
  icon: LucideIcon
  items: AddItem[]
  sub?: { label: string; icon: LucideIcon; items: AddItem[] }
}

const note = (kind: BoardNoteKind): AddAction => ({ type: 'note', kind })

/** The board's add menu, grouped by what the card is for. */
export const ADD_GROUPS: AddGroup[] = [
  {
    label: '기본',
    icon: Type,
    items: [
      { label: '텍스트', icon: Type, action: note('text') },
      { label: '스티커 메모', icon: StickyNote, action: note('sticky') },
      { label: '체크리스트', icon: CheckSquare, action: note('checklist') }
    ]
  },
  {
    label: '문서',
    icon: FolderOpen,
    items: [
      { label: '아티팩트', icon: FileBox, action: { type: 'artifact' } },
      { label: 'MD 문서', icon: FileText, action: { type: 'markdown' } },
      { label: '이미지 (시안, 스크린샷)', icon: ImageIcon, action: note('image') },
      { label: '코드 파일 (SQL 등, 복사용)', icon: FileCode2, action: { type: 'code' } }
    ]
  },
  {
    label: '관리',
    icon: LayoutList,
    items: [
      { label: '칸반', icon: Columns3, action: note('kanban') },
      { label: '결정 대기 (나를 기다리는 창)', icon: Bell, action: note('decisions') }
    ]
  },
  {
    label: '시각화',
    icon: Waypoints,
    items: [
      { label: '웹 타일 (localhost, Figma 주소)', icon: Globe, action: note('web') },
      {
        label: '릴레이 시작 (지휘가 여러 AI 에게 나눠 맡김)',
        icon: Workflow,
        action: { type: 'relay' }
      }
    ]
  },
  {
    label: '연결',
    icon: Link2,
    items: [
      { label: 'Git 상태 카드', icon: GitBranch, action: note('git') },
      { label: 'Git 흐름 (브랜치 그래프)', icon: GitGraph, action: note('gitgraph') },
      { label: '공유 지침 (AGENTS.md 연결)', icon: Share2, action: note('shared') },
      { label: '협업 현황 세트 (결정 대기, 공유 지침)', icon: Users, action: { type: 'team' } }
    ],
    sub: {
      label: '외부 툴 상태 (릴레이 흐름에 노드로)',
      icon: Plug,
      items: [
        { label: 'GitHub (PR, CI 상태)', icon: Github, action: { type: 'tool', tool: 'github' } },
        { label: 'Figma', icon: Figma, action: { type: 'tool', tool: 'figma' } },
        { label: 'Chrome', icon: Chrome, action: { type: 'tool', tool: 'chrome' } },
        { label: 'Linear', icon: ListTodo, action: { type: 'tool', tool: 'linear' } }
      ]
    }
  }
]
