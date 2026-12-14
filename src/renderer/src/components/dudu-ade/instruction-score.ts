/** One thing that lowered an instruction file's score, with how much and what to do about it. */
export type ScoreIssue = { label: string; penalty: number; hint: string }
export type InstructionScore = { score: number; tokens: number; issues: ScoreIssue[] }

/** Rough token count: Korean is about one token per syllable, other text about four characters per token. */
export const estimateTokens = (text: string): number => {
  const hangul = (text.match(/[가-힣]/g) ?? []).length
  return Math.round(hangul + (text.length - hangul) / 4)
}

const DATED = /\(\s*\d{3,4}\s*(추가|수정|변경)\s*\)|\d{4}\s*(추가|수정)\b/g
const STRONG = /반드시|절대|무조건|\bMUST\b|\bNEVER\b|\bIMPORTANT\b|\bCRITICAL\b/g

/**
 * How light and tidy an instruction file is, 0 to 100. It is read on every turn, so size costs the most; repeats,
 * dated add-ons, very long lines, missing headings and piled-up emphasis also cost. Computed locally, nothing is sent.
 */
export function scoreInstruction(text: string): InstructionScore {
  const tokens = estimateTokens(text)
  const lines = text.split('\n')
  const issues: ScoreIssue[] = []
  const add = (label: string, penalty: number, hint: string): void => {
    if (penalty > 0) {
      issues.push({ label, penalty: Math.round(penalty), hint })
    }
  }
  add(
    `크기 약 ${tokens.toLocaleString()} 토큰`,
    Math.min(30, Math.max(0, ((tokens - 2000) / 4000) * 30)),
    '매 턴 읽히므로 가끔 쓰는 규칙은 스킬이나 별도 문서로 옮기면 가벼워집니다'
  )
  const seen = new Map<string, number>()
  for (const line of lines) {
    const key = line.trim().replace(/^[-*>\d.\s]+/, '')
    if (key.length > 15) {
      seen.set(key, (seen.get(key) ?? 0) + 1)
    }
  }
  const repeats = [...seen.values()].reduce((sum, n) => sum + (n - 1), 0)
  add(
    `같은 문장 ${repeats}번 반복`,
    Math.min(20, repeats * 4),
    '같은 규칙은 한 곳에만 두고 나머지는 지웁니다'
  )
  const dated = (text.match(DATED) ?? []).length
  add(
    `날짜 붙여 덧붙인 규칙 ${dated}개`,
    Math.min(15, dated * 3),
    '날짜를 붙여 덧붙이지 말고 기존 문장을 고쳐 합칩니다'
  )
  const long = lines.filter((line) => line.length > 400).length
  add(`아주 긴 줄 ${long}개`, Math.min(10, long * 2), '한 줄에 한 규칙만 두고 짧게 나눕니다')
  const headings = lines.filter((line) => /^#{1,4}\s/.test(line)).length
  add(
    '제목 구조 부족',
    lines.length > 60 && headings < 3 ? 10 : 0,
    '주제별 제목(##)으로 나누면 필요한 규칙을 찾기 쉽습니다'
  )
  const strong = (text.match(STRONG) ?? []).length
  add(
    `강조어 ${strong}개`,
    Math.min(10, Math.max(0, strong - 8)),
    '강조어가 많으면 무엇이 중요한지 흐려집니다. 꼭 필요한 곳에만 둡니다'
  )
  const score = Math.max(0, 100 - issues.reduce((sum, issue) => sum + issue.penalty, 0))
  return { score, tokens, issues: issues.toSorted((a, b) => b.penalty - a.penalty) }
}

export const scoreTone = (score: number): string =>
  score >= 80
    ? 'bg-emerald-500/15 text-emerald-300'
    : score >= 60
      ? 'bg-amber-500/15 text-amber-300'
      : 'bg-red-500/15 text-red-300'
