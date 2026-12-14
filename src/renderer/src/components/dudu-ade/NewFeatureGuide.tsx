import { useState } from 'react'
import {
  Bell,
  Cpu,
  Gauge,
  LayoutTemplate,
  Image as ImageIcon,
  Plug,
  Forward,
  GitFork,
  HelpCircle,
  Save,
  Share2,
  Workflow,
  Waypoints,
  type LucideIcon
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { readPersistedJson, writePersistedJsonSoon } from './dudu-ade-persistence'

/** Bump when the guide gains pages, so a new build shows it once again. */
const GUIDE_VERSION = '2026-12-14f'
const SEEN_KEY = 'dudu-ade:guide-seen'

const PAGES: { icon: LucideIcon; title: string; steps: string[] }[] = [
  {
    icon: Cpu,
    title: '모델 칩: 창마다 모델 바꾸기',
    steps: [
      '카드 제목 옆 모델 칩을 누릅니다',
      'Claude 창은 모델(fable, opus, sonnet, haiku)과 노력 수준을 그 자리에서 바꿉니다',
      'Codex, Gemini 창은 "다른 AI 에게 넘기기"로 맡깁니다'
    ]
  },
  {
    icon: Forward,
    title: '넘기기: 다른 AI 에게 일 맡기기',
    steps: [
      '카드 헤더의 → 아이콘을 누릅니다',
      '맡길 일(설계, 탐색, 구현, 리뷰, 승인)을 고르면 맞는 AI 가 정해집니다',
      '새 창이나 열린 창을 고르고 넘길 내용을 확인해 보냅니다. 두 카드 사이에 연결선이 생깁니다'
    ]
  },
  {
    icon: Workflow,
    title: '릴레이: 노드 하나가 보드의 터미널 하나',
    steps: [
      '"+ 추가" 메뉴나 보드 위쪽 "릴레이 시작"에서 헤드 터미널과 노드로 넣을 터미널을 고릅니다',
      '▶ 실행에 목표를 적거나, 헤드 터미널에서 상의한 뒤 "시작해줘" 라고 하면 헤드가 노드별로 나눠 맡깁니다',
      '각 노드의 터미널에 지시가 들어가고, 결과는 .dudu-relay 파일로 주고받습니다(git 제외 자동 등록)'
    ]
  },
  {
    icon: Waypoints,
    title: '흐름 보기: 누가 무슨 일을 하는지 보고 고치기',
    steps: [
      '노드를 누르면 옆에 팝오버가 뜹니다. 진행 상황을 보고 그 터미널에 바로 지시할 수 있고, 설정 더 보기에서 터미널, 모델, 역할을 바꾸거나 새 터미널을 엽니다',
      '연결선 위 이름표를 누르면 연결 관계(규칙, 방향, 알림 시점)를 고치고 적용합니다. 새 선은 관계가 자동으로 정해지고, 보드의 터미널 연결선과 같은 것입니다',
      '노드 오른쪽 위 터미널 아이콘은 원본 터미널로 이동하고, 아래쪽 작은 아이콘은 산출물을 엽니다(코드는 VS Code)'
    ]
  },
  {
    icon: GitFork,
    title: '서브에이전트: 생겼다가 사라지는 작은 노드',
    steps: [
      '담당 창이 서브에이전트를 쓰면 그 노드 아래에 작은 노드가 생깁니다',
      '90초 동안 활동이 없으면 자동으로 사라집니다',
      '누르면 맡은 일과 최근 고친 파일을 바로 볼 수 있습니다(Claude 창 기준)'
    ]
  },
  {
    icon: Share2,
    title: '공유 지침 카드: 모든 AI 가 같은 규칙 읽기',
    steps: [
      '보드의 "+ 카드"에서 "공유 지침"을 추가합니다',
      'AGENTS.md 하나를 원본으로, CLAUDE.md 와 GEMINI.md 는 @AGENTS.md 로 가져옵니다. Codex 는 AGENTS.md 를 직접 읽습니다',
      '파일 상자를 누르면 그 자리에서 고치고 저장합니다. 끊긴 곳은 "공유 연결 만들기"로 잇습니다'
    ]
  },
  {
    icon: Bell,
    title: '받은편지함: 나를 기다리는 일 한곳에',
    steps: [
      '툴바의 종 아이콘에 개수가 뜹니다. 권한 확인, 릴레이 제안, 결과 파일이 없는 노드, 적용 안 된 연결 규칙, 같은 파일을 고친 노드, 노드가 남긴 "사람 확인 필요" 가 모입니다',
      '급한 순서로 정렬되고, 누르면 그 터미널로 이동합니다. 결정 대기 카드도 같은 목록입니다',
      '릴레이의 "리뷰 상한" 을 켜면 확인할 일이 쌓였을 때 헤드가 다음 일을 바로 맡기지 않고 기다립니다'
    ]
  },
  {
    icon: Gauge,
    title: '릴레이를 믿고 맡기기: 완료, 한도, 재개',
    steps: [
      '노드는 창이 멈추고 결과 파일까지 생겨야 완료됩니다. 결과 파일에는 바꾼 파일, 테스트, 위험도가 정해진 형식으로 담겨 팝오버의 증거 묶음에 보입니다',
      '노드 카드 아래 막대는 그 AI 계정의 사용량입니다. 한도에 걸리면 기다렸다가 풀리면 이어서 진행하라고 자동으로 보냅니다',
      '앱을 다시 열어 멈춘 노드는 "멈춘 노드 다시 보내기" 로 이어 갑니다. 노드나 연결선을 지우면 알림의 "되돌리기" 로 되돌릴 수 있습니다'
    ]
  },
  {
    icon: LayoutTemplate,
    title: '새 보드: 단계별로 정하기',
    steps: [
      '템플릿을 고르면 창과 역할, 기본 릴레이 순서로 정합니다. 역할 이름(지휘, 구현 등)과 맡는 범위를 바꿀 수 있습니다',
      'APP_dev, QA, Code_review 처럼 역할에 맞는 데스크 창은 자리에 먼저 추천되어, 새 창을 덜 엽니다',
      '연결선은 모두 굵게 그려지고, 선을 눌러 색과 모양(실선, 긴 점선, 점선)을 고를 수 있습니다'
    ]
  },
  {
    icon: Plug,
    title: '릴레이 안의 툴 노드: GitHub, Figma, Chrome, Linear',
    steps: [
      '릴레이 흐름 오른쪽 위 "+ 툴 노드"로 GitHub, Figma, Chrome, Linear 노드를 넣습니다. 담당 노드의 오른쪽 점을 끌어 이어 줍니다',
      '담당 창이 gh 명령이나 Figma, Chrome, Linear 를 쓰면 툴 노드가 자동으로 생기고, 쓰는 중에는 연결선 위로 점이 움직입니다',
      'GitHub 노드는 지금 브랜치의 PR 상태(CI 검사 중, CI 실패, 리뷰 대기, merge 준비 완료)를 보여 주고, 누르면 누가 무엇을 했는지 보입니다'
    ]
  },
  {
    icon: ImageIcon,
    title: '시안 바로 띄우기: Figma, localhost, 이미지',
    steps: [
      '웹 카드에 Figma 주소를 넣으면 임베드로, localhost 주소를 넣으면 화면이 바로 열립니다',
      'Finder 에서 이미지 파일을 보드에 끌어다 놓으면 이미지 카드가 생깁니다',
      '기획과 디자인 템플릿에는 웹 카드와 이미지 카드가 기본으로 들어 있습니다'
    ]
  },
  {
    icon: Save,
    title: '자동 저장',
    steps: [
      '릴레이 흐름의 위치, 연결선, 아이콘은 보드와 함께 저장됩니다',
      '넘기기와 릴레이 창에서 고른 설정, 흐름 펼침, 통합 뷰 선택은 다음에도 그대로입니다',
      '이 안내는 보드 왼쪽 아래 "새 기능 안내"에서 다시 볼 수 있습니다'
    ]
  }
]

/** Shown once per new build, and from the corner button any time. */
export function NewFeatureGuide(): React.JSX.Element {
  const [open, setOpen] = useState(
    () => readPersistedJson<string>(SEEN_KEY, '', (v) => typeof v === 'string') !== GUIDE_VERSION
  )
  const [page, setPage] = useState(0)
  const close = (): void => {
    writePersistedJsonSoon(SEEN_KEY, GUIDE_VERSION, 0)
    setOpen(false)
    setPage(0)
  }
  const current = PAGES[page]
  const Icon = current.icon
  const last = page === PAGES.length - 1

  return (
    <>
      <button
        type="button"
        data-board-card
        onPointerDown={(event) => event.stopPropagation()}
        onClick={() => setOpen(true)}
        className="absolute bottom-3 left-3 z-30 flex items-center gap-1 rounded-full border border-border bg-background/95 px-2.5 py-1 text-2xs text-muted-foreground shadow hover:text-foreground"
      >
        <HelpCircle className="size-3.5" />
        새 기능 안내
      </button>
      <Dialog open={open} onOpenChange={(next) => !next && close()}>
        <DialogContent className="w-[min(560px,94vw)] sm:max-w-[min(560px,94vw)]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Icon className="size-5 text-primary" />
              {current.title}
            </DialogTitle>
            <DialogDescription>{`새 기능 안내 ${page + 1}/${PAGES.length}`}</DialogDescription>
          </DialogHeader>
          <ol className="flex flex-col gap-2 text-sm">
            {current.steps.map((step, index) => (
              <li key={step} className="flex gap-2">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-2xs font-semibold text-primary">
                  {index + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
          <div className="flex justify-center gap-1.5 pt-1">
            {PAGES.map((entry, index) => (
              <button
                key={entry.title}
                type="button"
                aria-label={`${index + 1}번째 안내`}
                onClick={() => setPage(index)}
                className={cn('size-2 rounded-full bg-muted', index === page && 'bg-primary')}
              />
            ))}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={close}>
              {last ? '닫기' : '건너뛰기'}
            </Button>
            {page > 0 && (
              <Button variant="outline" onClick={() => setPage(page - 1)}>
                이전
              </Button>
            )}
            <Button onClick={() => (last ? close() : setPage(page + 1))}>
              {last ? '시작하기' : '다음'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
