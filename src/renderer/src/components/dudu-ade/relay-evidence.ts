import type { RelayNode } from './relay'

/** What a node's result file says, in the fixed sections the worker prompt asks for. */
export type Evidence = {
  files: string[]
  reason: string
  tests: string
  risk: 'low' | 'medium' | 'high' | null
  /** Lines the node marked as needing a person; they go to the inbox. */
  needsHuman: string[]
}

/** The sections every result file is asked to have, so the head, reviewers and the board read them the same way. */
export const EVIDENCE_FORMAT = [
  '## 바꾼 파일 (한 줄에 하나)',
  '## 이유',
  '## 테스트 (돌린 것과 결과)',
  '## 위험도 (낮음, 보통, 높음 중 하나와 이유)',
  '## 사람 확인 필요 (없으면 "없음")'
].join('\n')

const section = (md: string, title: string): string => {
  const match = new RegExp(
    `^##\\s*${title}[^\\n]*\\n([\\s\\S]*?)(?=^##\\s|$(?![\\s\\S]))`,
    'm'
  ).exec(md)
  return match ? match[1].trim() : ''
}

const lines = (text: string): string[] =>
  text
    .split('\n')
    .map((line) => line.replace(/^\s*(?:[-*]|\d+[.)])\s+/, '').trim())
    // "없음", "없음.", **없음** and the like all mean nothing to list.
    .filter((line) => line && !/^["'`*\s]*없음/.test(line))

/** Reads a result file's evidence sections; missing sections stay empty. */
export function parseEvidence(md: string): Evidence {
  const risk = section(md, '위험도')
  return {
    files: lines(section(md, '바꾼 파일')),
    reason: section(md, '이유'),
    tests: section(md, '테스트'),
    // The first level word decides, so "낮음, 높은 위험은 없음" reads as low.
    risk:
      ({ 높음: 'high', 보통: 'medium', 낮음: 'low' } as const)[
        (/높음|보통|낮음/.exec(risk)?.[0] ?? '') as '높음' | '보통' | '낮음'
      ] ?? null,
    needsHuman: lines(section(md, '사람 확인 필요'))
  }
}

export const RISK_LABEL = { low: '낮음', medium: '보통', high: '높음' } as const

/** Inbox items from finished nodes: what they marked for a person, and results whose risk is high. */
export function evidenceItems(
  nodes: readonly Pick<RelayNode, 'id' | 'role' | 'cardKey' | 'evidence' | 'state' | 'batch'>[]
): { key: string; cardKey: string; level: 'high' | 'medium'; reason: string }[] {
  return nodes.flatMap((node) => {
    const ev = node.evidence
    if (!ev || !node.cardKey || node.state !== 'done') {
      return []
    }
    return [
      ...ev.needsHuman.map((line, index) => ({
        key: `relay:${node.id}:${node.batch ?? 0}:human:${index}`,
        cardKey: node.cardKey!,
        level: 'high' as const,
        reason: `${node.role}: ${line}`
      })),
      ...(ev.risk === 'high'
        ? [
            {
              key: `relay:${node.id}:${node.batch ?? 0}:risk`,
              cardKey: node.cardKey,
              level: 'medium' as const,
              reason: `${node.role} 결과의 위험도가 높습니다. 증거 묶음을 확인해 주세요`
            }
          ]
        : [])
    ]
  })
}
