import { newBoardId, type BoardCardGeometry, type BoardNote } from './board-layout-state'
import type { BoardKind, TemplatePlan, TemplateWorktree } from './board-templates'

/* Starter areas and cards for each built-in board kind; split from board-templates.ts to keep files small. */

const card = (x: number, y: number, w: number, h: number): BoardCardGeometry => ({ x, y, w, h })
const kanban = (columns: string[], items: string[] = []): BoardNote => ({
  kind: 'kanban',
  columns,
  items: items.map((text) => ({ id: newBoardId(), text, column: 0 }))
})
const checklist = (items: string[]): BoardNote => ({
  kind: 'checklist',
  items: items.map((text) => ({ id: newBoardId(), text }))
})
const text = (value: string): BoardNote => ({ kind: 'text', text: value, items: [] })
const sticky = (value: string): BoardNote => ({ kind: 'sticky', text: value, items: [] })
const web = (url = ''): BoardNote => ({ kind: 'web', url, items: [] })

/** Areas and starter cards for each kind; terminals are added by hand into the empty areas. */
export function plan(kind: BoardKind, worktrees: TemplateWorktree[]): TemplatePlan {
  switch (kind) {
    case 'code': {
      const repos = worktrees.slice(0, 6)
      return {
        areas: [
          { name: '진행 단계', x: 0, y: 0, w: 1400, h: 520 },
          { name: '브랜치 상태', x: 0, y: 600, w: 1400, h: 380 },
          { name: '작업 창', x: 1480, y: 0, w: 1400, h: 980 },
          { name: 'Git 흐름', x: 0, y: 1060, w: 1400, h: 640 }
        ],
        pieces: [
          {
            area: 0,
            note: kanban(['질문', '구현', '테스트', '수정', '코드 리뷰', '승인 대기', '완료']),
            at: card(20, 50, 1360, 440)
          },
          {
            area: 3,
            note: { kind: 'gitgraph', items: [] },
            at: card(20, 1110, 1360, 570)
          },
          ...repos.map((repo, index) => ({
            area: 1,
            note: { kind: 'git' as const, worktreeId: repo.id, items: [] },
            at: card(20 + index * 230, 650, 210, 300)
          }))
        ]
      }
    }
    case 'design':
      return {
        areas: [
          { name: '시안', x: 0, y: 0, w: 1400, h: 900 },
          { name: '미리보기와 기획', x: 1480, y: 0, w: 1400, h: 900 }
        ],
        pieces: [
          { area: 0, note: web(), at: card(20, 50, 660, 820) },
          { area: 0, note: { kind: 'image', items: [] }, at: card(720, 50, 660, 820) },
          { area: 1, note: web('http://localhost:5173'), at: card(1500, 50, 660, 820) },
          {
            area: 1,
            note: text(
              'Figma 주소나 localhost 주소를 웹 카드에 넣으면 바로 보입니다. 이미지 파일은 보드나 이미지 카드에 끌어다 놓습니다. 기획 문서는 MD 카드로 올립니다.'
            ),
            at: card(2200, 50, 360, 160)
          }
        ]
      }
    case 'docs':
      return {
        areas: [
          { name: '문서', x: 0, y: 0, w: 1000, h: 960 },
          { name: '작업 창', x: 1080, y: 0, w: 1000, h: 960 }
        ],
        pieces: [
          {
            area: 0,
            note: text(
              'MD 카드로 문서를 올리면 이 자리에서 바로 읽고 수정합니다. 옆 작업 창과 함께 봅니다.'
            ),
            at: card(20, 50, 360, 160)
          },
          {
            area: 0,
            note: checklist(['결론 먼저 쓰기', '근거 출처 표시', '결정이 필요한 항목 표시']),
            at: card(20, 240, 280, 240)
          }
        ]
      }
    case 'research':
      return {
        areas: [
          { name: '질문', x: 0, y: 0, w: 420, h: 560 },
          { name: '모델별 답', x: 500, y: 0, w: 1260, h: 560 },
          { name: '결론', x: 1840, y: 0, w: 460, h: 560 }
        ],
        pieces: [
          { area: 0, note: sticky('조사할 질문 한 줄'), at: card(20, 50, 380, 300) },
          {
            area: 2,
            note: text('일치하는 점, 갈리는 점, 다음 할 일'),
            at: card(1860, 50, 420, 320)
          }
        ]
      }
    case 'operation':
      return {
        areas: [
          { name: '단계별 체크리스트', x: 0, y: 0, w: 1260, h: 360 },
          { name: '문제 대응', x: 0, y: 440, w: 1260, h: 460 },
          { name: '운영 창', x: 1340, y: 0, w: 1300, h: 900 }
        ],
        pieces: [
          {
            area: 0,
            note: checklist(['장비와 물품 반입', '자리 배치', '네트워크 연결']),
            at: card(20, 50, 280, 280)
          },
          {
            area: 0,
            note: checklist(['결제 시험', '안내 문구 확인', '첫 진행 확인']),
            at: card(320, 50, 280, 280)
          },
          {
            area: 0,
            note: checklist(['대기 줄 안내', '진행 상황 공유']),
            at: card(620, 50, 280, 280)
          },
          {
            area: 0,
            note: checklist(['장비 정리', '생긴 문제 기록']),
            at: card(920, 50, 280, 280)
          },
          {
            area: 1,
            note: kanban(['증상', '먼저 볼 것', '조치', '안 되면 누구에게']),
            at: card(20, 490, 1220, 380)
          }
        ]
      }
    case 'content':
      return {
        areas: [
          { name: '콘텐츠 흐름', x: 0, y: 0, w: 1400, h: 520 },
          { name: '자산과 시안', x: 0, y: 600, w: 1400, h: 520 },
          { name: '작업 창', x: 1480, y: 0, w: 1000, h: 1120 }
        ],
        pieces: [
          { area: 0, note: kanban(['기획', '시안', '검토', '게시']), at: card(20, 50, 1360, 440) },
          {
            area: 1,
            note: text('자산 패널이나 시안 이미지를 이 영역에 놓습니다.'),
            at: card(20, 650, 360, 160)
          }
        ]
      }
    case 'decision':
      return {
        areas: [
          { name: '결정 대기열', x: 0, y: 0, w: 1100, h: 520 },
          { name: '근거 문서', x: 1180, y: 0, w: 1000, h: 520 }
        ],
        pieces: [
          {
            area: 0,
            note: kanban(['질문', '승인 대기', '검토 중', '결정됨']),
            at: card(20, 50, 1060, 440)
          },
          {
            area: 1,
            note: text('결정마다 근거 문서를 MD 카드로 올려 두고, 결정되면 칸반 카드를 옮깁니다.'),
            at: card(1200, 50, 360, 160)
          }
        ]
      }
    case 'pipeline':
      return {
        areas: [
          { name: '계획', x: 0, y: 0, w: 760, h: 900 },
          { name: '실행', x: 840, y: 0, w: 760, h: 900 },
          { name: '교차 검토', x: 1680, y: 0, w: 760, h: 900 }
        ],
        pieces: [
          {
            area: 0,
            note: sticky('목표, 이유, 완료 기준을 정리하고 작업 브리프 한 장을 씁니다.'),
            at: card(20, 50, 340, 240)
          },
          {
            area: 1,
            note: sticky('브리프대로 구현하거나 문서를 씁니다.'),
            at: card(860, 50, 340, 240)
          },
          {
            area: 2,
            note: sticky('결과를 맥락 없이 읽고 빠진 위험과 반대 근거만 돌려줍니다'),
            at: card(1700, 50, 340, 240)
          }
        ],
        links: [
          {
            from: 0,
            to: 1,
            label: '브리프',
            rule: '계획이 끝나면 작업 브리프 파일 경로를 실행 쪽에 보낸다. 실행 쪽은 브리프 밖의 일을 하지 않는다'
          },
          {
            from: 1,
            to: 2,
            label: '검토 요청',
            rule: '실행이 끝나면 결과 파일 경로를 검토 쪽에 보낸다. 검토 쪽은 고치지 않고 위험과 반론만 돌려준다'
          }
        ]
      }
    case 'compare':
      return {
        areas: [
          { name: '과제', x: 0, y: 0, w: 420, h: 720 },
          { name: '후보 결과', x: 500, y: 0, w: 1260, h: 720 },
          { name: '선택', x: 1840, y: 0, w: 420, h: 720 }
        ],
        pieces: [
          {
            area: 0,
            note: sticky('같은 과제를 여러 에이전트에 줍니다. 과제와 완료 기준을 한 줄로'),
            at: card(20, 50, 380, 300)
          },
          {
            area: 1,
            note: text('후보 A 요약: 결과, 시험, 비용'),
            at: card(520, 50, 380, 160)
          },
          {
            area: 1,
            note: text('후보 B 요약: 결과, 시험, 비용'),
            at: card(920, 50, 380, 160)
          },
          {
            area: 1,
            note: text('후보 C 요약: 결과, 시험, 비용'),
            at: card(1320, 50, 380, 160)
          },
          {
            area: 2,
            note: checklist(['완료 기준을 모두 만족', '시험 통과', '비용 확인', '고른 이유 기록']),
            at: card(1860, 50, 380, 300)
          }
        ]
      }
    case 'eval':
      return {
        areas: [
          { name: '대표 과제', x: 0, y: 0, w: 420, h: 760 },
          { name: '전후 결과', x: 500, y: 0, w: 860, h: 760 },
          { name: '판정', x: 1440, y: 0, w: 420, h: 760 }
        ],
        pieces: [
          {
            area: 0,
            note: checklist(Array.from({ length: 10 }, (_, index) => `과제 ${index + 1}`)),
            at: card(20, 50, 380, 680)
          },
          {
            area: 1,
            note: text('바꾸기 전: 과제별 결과, 비용, 걸린 시간(같은 과제를 2번 이상)'),
            at: card(520, 50, 400, 200)
          },
          {
            area: 1,
            note: text('바꾼 뒤: 과제별 결과, 비용, 걸린 시간(같은 과제를 2번 이상)'),
            at: card(940, 50, 400, 200)
          },
          {
            area: 2,
            note: text('뒤집힌 과제, 비용 차이, 유지할지 되돌릴지'),
            at: card(1460, 50, 380, 320)
          }
        ]
      }
    default:
      return { areas: [], pieces: [] }
  }
}
