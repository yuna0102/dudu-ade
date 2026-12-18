import { describe, expect, it } from 'vitest'
import { decisionItems } from './decision-items'
import { linkColor, linkDash } from './link-style'
import type { BoardRelay } from './relay'
import { conflictItems, fileConflicts } from './relay-conflicts'
import { evidenceItems, parseEvidence } from './relay-evidence'
import { statusLine } from './relay-process'
import { stuckNodes } from './relay-resume'
import { isLimited, nodeAgent, usageFor } from './relay-usage'

const relay: BoardRelay = {
  id: 'r1',
  goal: '알림 끄기 추가',
  worktreeId: 'w',
  worktreePath: '/repo',
  where: 'app, dev',
  nodes: [
    { id: 'h', role: '지휘', cardKey: 'kh', member: 'fable', conductor: true },
    { id: 'dev', role: '구현', cardKey: 'kd', member: 'opus', scope: '화면과 로직' },
    { id: 'qa', role: 'QA 점검', cardKey: 'kq', member: 'gemini' },
    { id: 'cr', role: '최종 검수', member: 'codex' }
  ],
  edges: [
    ['h', 'dev'],
    ['h', 'qa'],
    ['dev', 'cr']
  ],
  confirmEach: false,
  planMtime: 0,
  batch: 0
}

describe('stage 1 additions', () => {
  it('shows a node waiting for its result file', () => {
    expect(statusLine({ cardKey: 'k', state: 'seen', awaitingFile: true }, 'done')).toBe(
      '결과 파일을 기다립니다'
    )
  })

  it('puts unapplied relations and missing results in the inbox', () => {
    const items = decisionItems(
      [{ key: 'kd' } as never, { key: 'kq' } as never],
      new Map(),
      {
        ...relay,
        nodes: relay.nodes.map((n) => (n.id === 'dev' ? { ...n, awaitingFile: true } : n))
      },
      [{ id: 'l', from: 'kq', to: 'kd', rule: '고쳐 주세요' }],
      {}
    )
    expect(items.map((i) => i.key)).toEqual(['link:l', 'relay:dev:file'])
  })

  it('draws each line in its own color and dash', () => {
    expect(linkColor({ color: '#10B981' })).toBe('#10B981')
    expect(linkColor({ color: 'red' })).toBe('#6E48E5')
    expect(linkDash('dotted', 2)).toBe('4 10')
    expect(linkDash('solid')).toBeUndefined()
  })
})

describe('stage 2 and 3 additions', () => {
  it('reads the evidence sections of a result file', () => {
    const ev = parseEvidence(
      '## 바꾼 파일\n- src/a.ts\n- src/b.ts\n## 이유\n토글 추가\n## 테스트\nvitest 통과\n## 위험도\n높음, 설정 저장 경로 변경\n## 사람 확인 필요\n- 문구 확인\n'
    )
    expect(ev).toMatchObject({
      files: ['src/a.ts', 'src/b.ts'],
      tests: 'vitest 통과',
      risk: 'high',
      needsHuman: ['문구 확인']
    })
    expect(parseEvidence('## 사람 확인 필요\n없음').needsHuman).toEqual([])
    const items = evidenceItems([
      { id: 'dev', role: '구현', cardKey: 'kd', state: 'done', evidence: ev }
    ])
    expect(items.map((i) => i.level)).toEqual(['high', 'medium'])
  })

  it('finds nodes that edited the same file', () => {
    const files = new Map([
      ['dev', new Set(['/r/a.ts', '/r/b.ts'])],
      ['qa', new Set(['/r/b.ts'])],
      ['cr', new Set<string>()]
    ])
    expect(fileConflicts(files)).toEqual([{ a: 'dev', b: 'qa', files: ['/r/b.ts'] }])
    expect(conflictItems(relay, fileConflicts(files))[0].reason).toContain('b.ts')
  })

  it('calls a running node stuck only after a minute without its window working', () => {
    const run = {
      ...relay,
      nodes: relay.nodes.map((n) =>
        n.id === 'dev' ? { ...n, state: 'running' as const, sentAt: 0 } : n
      )
    }
    expect(stuckNodes(run, () => 'active', 120_000).map((n) => n.id)).toEqual(['dev'])
    expect(stuckNodes(run, () => 'working', 120_000)).toEqual([])
    expect(stuckNodes(run, () => 'active', 30_000)).toEqual([])
  })

  it('takes the tighter usage window of the node provider', () => {
    const window = (usedPercent: number) => ({
      usedPercent,
      windowMinutes: 300,
      resetsAt: 1,
      resetDescription: '3시'
    })
    const limits = { claude: { session: window(40), weekly: window(100) } } as never
    expect(usageFor('claude', limits)).toMatchObject({ percent: 100 })
    expect(isLimited(usageFor('claude', limits))).toBe(true)
    expect(usageFor('codex', limits)).toBeNull()

    const agyLimits = {
      antigravity: {
        session: null,
        weekly: null,
        buckets: [
          {
            name: 'Gemini Pro',
            group: 'Gemini Pro',
            usedPercent: 80,
            windowMinutes: 10_080,
            resetsAt: null,
            resetDescription: '금요일'
          },
          {
            name: 'Gemini Flash',
            group: 'Gemini Flash',
            usedPercent: 100,
            windowMinutes: 300,
            resetsAt: null,
            resetDescription: '1시간 후'
          },
          {
            name: 'Gemini Flash Lite',
            group: 'Gemini Flash Lite',
            usedPercent: 15,
            windowMinutes: 300,
            resetsAt: null,
            resetDescription: '1시간 후'
          }
        ]
      }
    } as never
    expect(usageFor('antigravity', agyLimits, 'gemini-3.7-flash')).toMatchObject({
      percent: 100,
      limited: true
    })
    expect(usageFor('antigravity', agyLimits, 'flash_lite')).toMatchObject({
      percent: 15,
      limited: false
    })
    // A specific model with no matching pool must not inherit an exhausted Flash pool.
    expect(usageFor('antigravity', agyLimits, 'gemini-4-carbon')).toBeNull()
    // Unknown/generic model falls back to the tightest pool.
    expect(usageFor('antigravity', agyLimits)).toMatchObject({ percent: 100, limited: true })
    expect(nodeAgent({ member: 'opus' }, { agent: 'antigravity', model: 'Antigravity' })).toBe(
      'antigravity'
    )
  })
})

describe('code check fixes', () => {
  it('keeps leading digits and dots that belong to the text', () => {
    const ev = parseEvidence(
      '## 바꾼 파일\n- .github/workflows/ci.yml\n2FA.md\n## 위험도\n낮음, 높은 위험은 없음\n## 사람 확인 필요\n"없음"'
    )
    expect(ev.files).toEqual(['.github/workflows/ci.yml', '2FA.md'])
    expect(ev.risk).toBe('low')
    expect(ev.needsHuman).toEqual([])
  })
})
