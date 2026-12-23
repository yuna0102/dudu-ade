import {
  AudioLines,
  Bot,
  Brain,
  Compass,
  Gauge,
  LayoutDashboard,
  Monitor,
  Sparkles,
  SquareTerminal,
  Workflow
} from 'lucide-react'
import { DUDU_ADE_COPY } from './dudu-ade-copy'
import type { GuideChapter } from './guide-store'

const surface = (nth: number): string => `[aria-label="화면 전환"] button:nth-child(${nth})`
const dock = 'aside[aria-label="현황판"], button[aria-label^="현황판 열기"]'
const openDock = 'button[aria-label^="현황판 열기"]'
const dockTab = (nth: number): string => `aside[aria-label="현황판"] [role="tab"]:nth-child(${nth})`
const guide = (name: string): string => `[data-guide="${name}"]`
const field = (label: string): string => `form:has(textarea[aria-label="${label}"])`

/** The guide book: one chapter per menu, each step short enough to read at a glance. */
export const CHAPTERS: GuideChapter[] = [
  {
    id: 'start',
    icon: Compass,
    title: '처음 둘러보기',
    about: '꼭 필요한 것만 1분에',
    steps: [
      {
        panel: 'board',
        at: surface(1),
        title: '화면은 세 개입니다',
        text: 'Terminal은 일하는 곳, Brain은 만든 자료가 모이는 곳, Voice는 말로 시키는 곳입니다'
      },
      {
        panel: 'board',
        at: guide('give-work'),
        title: '일은 여기서 맡깁니다',
        text: '할 일을 적으면 맞는 터미널과 AI를 추천합니다. 어느 화면에서든 ⌘N으로 열립니다'
      },
      {
        panel: 'board',
        at: dock,
        press: [openDock, dockTab(1)],
        title: '내가 답할 것은 여기에 모입니다',
        text: '결정이 필요한 창부터 차례로 보입니다. 이곳만 봐도 놓치는 일이 없습니다'
      },
      {
        panel: 'assets',
        at: guide('brain-ask'),
        title: '자료는 물어보면 찾아 줍니다',
        text: '파일 이름이 기억나지 않아도 내용으로 물어보면 됩니다'
      },
      {
        panel: 'board',
        at: guide('book'),
        title: '잊어버리면 이 책을 여세요',
        text: '메뉴별 안내가 들어 있습니다. 필요한 것만 골라 다시 따라 할 수 있습니다'
      }
    ]
  },
  {
    id: 'board',
    icon: LayoutDashboard,
    title: '보드',
    about: '터미널과 메모를 펼쳐 놓는 작업대',
    steps: [
      {
        panel: 'board',
        at: guide('board-tabs'),
        title: '보드를 나눠 쓰기',
        text: '일마다 보드를 따로 둡니다. "새 보드"를 누르면 창과 역할을 단계별로 정해 줍니다'
      },
      {
        panel: 'board',
        at: guide('board-add'),
        title: '카드 추가하기',
        text: '터미널, 할 일, 웹 페이지, 결정 카드를 놓습니다. 이미지는 Finder에서 끌어다 놓아도 됩니다'
      },
      {
        panel: 'board',
        at: guide('toolbar'),
        title: '도구',
        text: '손 모양으로 화면을 옮기고, 네모로 구역을 만들고, 선으로 터미널을 잇습니다'
      },
      {
        panel: 'board',
        at: guide('minimap'),
        title: '미니맵',
        text: '카드가 많아 길을 잃으면 여기서 가고 싶은 곳을 누릅니다'
      }
    ]
  },
  {
    id: 'terminal',
    icon: SquareTerminal,
    title: '터미널 카드',
    about: '모델 바꾸기, 다른 AI에게 넘기기',
    steps: [
      {
        panel: 'board',
        at: '[aria-label="모델 바꾸기와 넘기기"]',
        title: '모델 바꾸기',
        text: '카드 제목 옆을 누르면 모델과 노력 수준을 그 자리에서 바꿉니다'
      },
      {
        panel: 'board',
        at: '[aria-label="다른 AI 에게 넘기기"]',
        title: '다른 AI에게 넘기기',
        text: '설계, 구현, 리뷰 가운데 맡길 일을 고르면 맞는 AI가 정해집니다. 보내기 전에 내용을 확인합니다'
      },
      {
        panel: 'board',
        at: `[aria-label="${DUDU_ADE_COPY.openInWorkspace}"]`,
        title: '크게 열기',
        text: '카드 대신 전체 화면에서 터미널을 씁니다. 왼쪽 메뉴의 보드를 누르면 돌아옵니다'
      }
    ]
  },
  {
    id: 'dock',
    icon: Gauge,
    title: '현황판',
    about: '답할 것, 창의 상태, 지난 대화',
    steps: [
      {
        panel: 'board',
        at: dock,
        press: [openDock, dockTab(1)],
        title: '창의 상태',
        text: '결정 필요, 확인 필요, 작업 중, 대기 순서로 보입니다. 누르면 그 창으로 갑니다'
      },
      {
        panel: 'board',
        at: dockTab(2),
        press: [openDock, dockTab(2)],
        title: '결정',
        text: '터미널이 묻거나 허락을 구하면 여기에 뜹니다. 그 창으로 가지 않고 바로 답할 수 있습니다'
      },
      {
        panel: 'board',
        at: dockTab(3),
        press: [openDock, dockTab(3)],
        title: '세션',
        text: '지난 대화를 찾아 이어 열거나 새 대화를 시작합니다. 이미 열린 대화는 그 창으로 갑니다'
      }
    ]
  },
  {
    id: 'work',
    icon: Sparkles,
    title: '일 맡기기',
    about: '⌘N 하나로 시작',
    steps: [
      {
        panel: 'board',
        at: guide('give-work'),
        title: '할 일 적기',
        text: '⌘N을 누르고 평소 말하듯 적습니다. 열린 터미널, 새 터미널, 새 폴더 가운데 맞는 곳을 추천합니다'
      },
      {
        title: '누가 할지 고치기',
        text: '추천이 마음에 들지 않으면 담당 AI와 하는 일을 바꾸거나 더합니다. 둘 이상이면 지휘 터미널이 순서대로 맡기고 결과를 모읍니다'
      },
      {
        panel: 'assets',
        title: '자료와 함께 맡기기',
        text: 'Brain에서 자료를 고르고 "이 자료로 일 맡기기"를 누르면 그 자료를 먼저 읽고 시작합니다'
      }
    ]
  },
  {
    id: 'brain',
    icon: Brain,
    title: 'Brain',
    about: '내용으로 이어진 내 자료',
    steps: [
      {
        panel: 'assets',
        at: 'nav[aria-label="Brain 주제"]',
        title: '주제',
        text: '폴더 위치가 아니라 내용을 읽고 묶었습니다. 누르면 펼쳐지고 그래프에서 그 주제만 밝아집니다. 반짝이 버튼은 처음부터 다시 정리합니다'
      },
      {
        panel: 'assets',
        at: guide('brain-ask'),
        title: '물어보기',
        text: '"환불 규정 어디 있었지?"처럼 물으면 관련 자료가 밝아지고 답이 나옵니다'
      },
      {
        panel: 'assets',
        at: guide('brain-import'),
        title: '자료 가져오기',
        text: 'Finder에서 고르거나 파일을 화면에 끌어다 놓습니다. 내용을 읽고 맞는 주제에 연결합니다'
      },
      {
        panel: 'assets',
        at: guide('brain-settings'),
        title: '그래프 설정',
        text: '이름이나 #태그로 거르고, 색과 점 크기, 선 길이를 바꿉니다'
      },
      {
        panel: 'assets',
        title: '그래프 움직이기',
        text: '점에 올리면 이어진 것만 밝아지고, 누르면 문서가 탭으로 열립니다. 점을 끌어 옮기거나 스크롤로 확대합니다'
      }
    ]
  },
  {
    id: 'voice',
    icon: AudioLines,
    title: 'Voice',
    about: '말로 묻고 맡기기',
    steps: [
      {
        panel: 'voice',
        at: guide('voice-talk'),
        title: '말하기',
        text: '바다나 마이크를 누르고 말합니다. 말을 멈추면 알아서 끝납니다. 처음 한 번은 음성 입력을 켜고 인식 모델을 받습니다'
      },
      {
        panel: 'voice',
        title: '이해한 과정 보기',
        text: '어떤 언어로 들었는지, 무슨 뜻으로 받아들였는지, 누구에게 맡길지 차례로 보입니다. 영어나 다른 언어로 말해도 됩니다'
      },
      {
        panel: 'voice',
        at: field('말하는 대신 적기'),
        title: '확인하고 보내기',
        text: '보내기 전에 꼭 물어봅니다. "응"이라고 답하면 전달됩니다. 말하기 어려운 곳에서는 글로 적습니다'
      }
    ]
  },
  {
    id: 'relay',
    icon: Workflow,
    title: '릴레이',
    about: '여러 AI가 이어서 일하기',
    steps: [
      {
        panel: 'board',
        at: guide('board-add'),
        title: '릴레이 만들기',
        text: '추가 메뉴에서 릴레이를 고르고, 지휘할 터미널과 일할 터미널을 정합니다'
      },
      {
        panel: 'board',
        title: '목표 하나로 실행',
        text: '실행에 목표를 적으면 지휘 터미널이 나눠 맡깁니다. 결과 파일까지 나와야 완료로 표시됩니다'
      },
      {
        panel: 'board',
        title: '중간에 고치기',
        text: '노드를 누르면 진행 상황을 보고 바로 지시할 수 있습니다. 선 위 이름표를 누르면 넘기는 규칙을 고칩니다'
      }
    ]
  },
  {
    id: 'mac',
    icon: Monitor,
    title: '다른 맥 이어 쓰기',
    about: '맥북에서 맥 스튜디오 쓰기',
    steps: [
      {
        panel: 'board',
        at: `[title="${DUDU_ADE_COPY.hostMenu}"]`,
        title: '맥 연결 안내',
        text: '여기를 누르고 "맥 연결 안내"를 고르면 계정 확인부터 연결까지 차례로 도와줍니다. 두 맥에서 한 번씩 하면 됩니다'
      },
      {
        panel: 'board',
        at: `[title="${DUDU_ADE_COPY.hostMenu}"]`,
        title: '맥 고르기',
        text: '연결한 뒤에는 여기서 고른 맥의 터미널이 보드에 나타납니다. 입력하면 그 맥에서 일합니다'
      },
      {
        title: '끊겨도 괜찮습니다',
        text: '연결이 끊긴 동안 적은 글은 보관했다가 이어서 보냅니다. 일은 원래 맥에서 계속됩니다'
      }
    ]
  },
  {
    id: 'agents',
    icon: Bot,
    title: '에이전트 메뉴',
    about: '사용량, 지침, 스킬, 연결',
    steps: [
      {
        panel: 'agents',
        at: guide('agents-nav'),
        title: '네 가지를 봅니다',
        text: '대시보드는 사용량과 일하는 창, 지침은 AI가 따르는 규칙, 스킬은 AI가 가진 재주, 연결은 계정과 외부 서비스입니다'
      },
      {
        panel: 'agents',
        title: '연결은 한곳에서',
        text: '슬랙, 리니어, 구글, 피그마가 어느 AI에 연결됐는지 보입니다. 끊긴 것은 옆의 단추로 바로 잇습니다'
      }
    ]
  }
]
