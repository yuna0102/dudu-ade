import type { BoardCardGeometry } from './board-layout-state'
import type { BoardKind, TemplateSlot } from './board-templates'

/* Window places each built-in template asks for; the new-board dialog fills them with existing or new terminals. */

const at = (x: number, y: number, w: number, h: number): BoardCardGeometry => ({ x, y, w, h })

export const TEMPLATE_SLOTS: Partial<Record<BoardKind, TemplateSlot[]>> = {
  code: [
    {
      area: 2,
      role: '구현',
      agent: 'claude',
      at: at(1500, 50, 660, 440),
      prompt:
        '이 보드의 진행 단계 칸반에서 구현 카드를 맡습니다. 끝나면 테스트 창에 결과를 넘겨 주세요.'
    },
    {
      area: 2,
      role: '테스트',
      agent: 'claude',
      at: at(2200, 50, 660, 440),
      prompt:
        '구현된 변경의 예외 케이스, 안정성, 보안을 점검하고 권장 조치 목록만 돌려주세요. 코드는 고치지 않습니다.'
    },
    {
      area: 2,
      role: '코드 리뷰',
      agent: 'codex',
      at: at(1500, 510, 660, 440),
      prompt: '병합 전 변경을 검수하고 줄일 수 있는 코드를 찾아 주세요.'
    }
  ],
  design: [
    {
      area: 1,
      role: '기획 창',
      agent: 'claude',
      at: at(2200, 230, 660, 640),
      prompt: '왼쪽 시안과 미리보기를 기준으로 기획 문서를 함께 다듬습니다.'
    }
  ],
  docs: [
    {
      area: 1,
      role: '작업 창',
      agent: 'claude',
      at: at(1100, 50, 960, 880),
      prompt: '왼쪽 문서를 읽고 결론부터 정리합니다. 근거에는 출처를 붙여 주세요.'
    }
  ],
  research: [
    { area: 1, role: '모델 A', agent: 'claude', at: at(520, 50, 400, 480), prompt: '' },
    { area: 1, role: '모델 B', agent: 'antigravity', at: at(940, 50, 400, 480), prompt: '' },
    { area: 1, role: '모델 C', agent: 'grok', at: at(1360, 50, 380, 480), prompt: '' }
  ],
  operation: [
    {
      area: 2,
      role: '운영 창',
      agent: 'claude',
      at: at(1360, 50, 1260, 820),
      prompt: '현장 체크리스트와 문제 대응표를 기준으로 진행 상황을 함께 관리합니다.'
    }
  ],
  content: [
    {
      area: 2,
      role: '콘텐츠 창',
      agent: 'claude',
      at: at(1500, 50, 960, 1040),
      prompt: '콘텐츠 흐름 칸반의 기획 카드부터 문구와 시안을 함께 만듭니다.'
    }
  ],
  pipeline: [
    {
      area: 0,
      role: '계획',
      agent: 'claude',
      at: at(20, 310, 720, 560),
      prompt: '목표, 이유, 완료 기준을 정리해 작업 브리프 한 장을 씁니다.'
    },
    {
      area: 1,
      role: '실행',
      agent: 'claude',
      at: at(860, 310, 720, 560),
      prompt: '받은 브리프대로만 작업합니다. 브리프 밖의 일은 하지 않습니다.'
    },
    {
      area: 2,
      role: '교차 검토',
      agent: 'antigravity',
      at: at(1700, 310, 720, 560),
      prompt: '결과를 맥락 없이 읽고 빠진 위험과 반대 근거만 돌려주세요. 고치지 않습니다.'
    }
  ],
  compare: [
    { area: 1, role: '후보 A', agent: 'claude', at: at(520, 230, 380, 460), prompt: '' },
    { area: 1, role: '후보 B', agent: 'codex', at: at(920, 230, 380, 460), prompt: '' },
    { area: 1, role: '후보 C', agent: 'antigravity', at: at(1320, 230, 380, 460), prompt: '' }
  ],
  eval: [
    {
      area: 1,
      role: '실행 창',
      agent: 'claude',
      at: at(520, 280, 820, 450),
      prompt: '대표 과제를 하나씩 실행하고 결과, 비용, 걸린 시간을 기록합니다.'
    }
  ]
}
