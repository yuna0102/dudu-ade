import type {
  HandoffDoc,
  PlanWindow,
  TaskPlan,
  TaskRole
} from '../../../../shared/dudu-ade-task-plan'
import { searchWords } from './brain-folders'

const role = (name: string, member: string, task: string, why: string): TaskRole => ({
  role: name,
  member,
  task,
  why
})

const REVIEW = '만든 AI와 다른 회사의 AI가 새 눈으로 확인합니다'

/** Who should do it: one AI for a small job, else a maker and a reviewer from different companies. */
export function suggestTeam(task: string): TaskRole[] {
  if (/고쳐|오류|버그|느려|안 ?돼|구현|코드|리팩/.test(task)) {
    return [
      role('구현', 'opus', '원인을 찾아 고치고 테스트까지 하기', '판단이 많은 수정에 강합니다'),
      role('점검', 'codex', '고친 내용을 처음 보는 눈으로 확인하기', REVIEW)
    ]
  }
  if (/조사|비교|자료|찾아|알아봐|리서치/.test(task)) {
    return [
      role('조사', 'gemini', '자료를 모으고 출처 남기기', '긴 자료를 한 번에 읽습니다'),
      role('정리', 'opus', '핵심만 한 장으로 정리하고 숫자 확인하기', '글의 구조를 잘 잡습니다')
    ]
  }
  if (/만들|제작|디자인|시안|페이지|기획|제안서/.test(task) && task.length > 12) {
    return [
      role('조사', 'gemini', '참고할 사례와 기존 자료 살펴보기', '긴 자료를 한 번에 읽습니다'),
      role('제작', 'opus', '초안을 만들고 다듬기', '판단이 많은 제작에 강합니다'),
      role('검토', 'codex', '빠진 내용과 어색한 부분 찾기', REVIEW)
    ]
  }
  return [role('담당', 'sonnet', '처음부터 끝까지 진행하기', '짧은 일을 빠르게 끝냅니다')]
}

const overlap = (words: readonly string[], text: string): number => {
  const lower = text.toLowerCase()
  return words.reduce((sum, word) => sum + (lower.includes(word) ? word.length : 0), 0)
}

const likeness = (words: readonly string[], window: PlanWindow): number =>
  overlap(words, window.name) * 2 + overlap(words, window.doing)

/** The open window a new one belongs beside: the most alike work, else one in the same workspace. */
export function windowBeside(
  text: string,
  windows: readonly PlanWindow[],
  workspaceId: string
): string | null {
  const words = searchWords(text)
  const best = windows
    .map((window) => ({
      window,
      alike: likeness(words, window),
      here: window.key.startsWith(`${workspaceId}::`) ? 1 : 0
    }))
    .toSorted((a, b) => b.alike - a.alike || b.here - a.here)[0]
  return best && (best.alike > 0 || best.here) ? best.window.key : null
}

export const folderNameFor = (task: string): string =>
  task
    .replace(
      /(을|를)?\s*(새로\s*)?(만들어|정리해|비교해|고쳐|조사해|작성해|해)\s*(줘|주세요)?[.!]*$/,
      ''
    )
    .replace(/[\\/:*?"<>|.]/g, ' ')
    .trim()
    .slice(0, 24) || '새 작업'

/** A plan at once, without asking an AI; the AI's own plan replaces it when it arrives. */
export function planLocally(
  task: string,
  windows: readonly PlanWindow[],
  handoffs: readonly HandoffDoc[]
): TaskPlan {
  const words = searchWords(task)
  const named = windows.find(
    (window) =>
      window.name.length > 1 && task.replace(/\s/g, '').includes(window.name.replace(/\s/g, ''))
  )
  const best = windows
    .map((window) => ({
      window,
      score: likeness(words, window)
    }))
    .toSorted((a, b) => b.score - a.score)[0]
  const match = named ?? (best && best.score >= 4 ? best.window : undefined)
  const doc = handoffs
    .map((handoff) => ({
      handoff,
      score: overlap([...words, ...(match ? [match.name.toLowerCase()] : [])], handoff.name)
    }))
    .toSorted((a, b) => b.score - a.score || b.handoff.mtime - a.handoff.mtime)[0]
  const fresh = /새로|새 (프로젝트|폴더|작업)/.test(task)
  return {
    place: match && !fresh ? 'window' : /새 (프로젝트|폴더)/.test(task) ? 'folder' : 'new',
    windowKey: match?.key ?? null,
    reason:
      match && !fresh
        ? '비슷한 일을 하고 있어 배경을 이미 알고 있습니다'
        : '지금 열린 창의 일과 섞이지 않습니다',
    folderName: folderNameFor(task),
    team: suggestTeam(task),
    handoff: doc && doc.score >= 2 ? doc.handoff.path : null
  }
}
