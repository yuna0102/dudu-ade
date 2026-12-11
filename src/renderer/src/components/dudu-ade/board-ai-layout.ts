import { newBoardId, type BoardNote } from './board-layout-state'
import type { TemplateLink, TemplatePiece, TemplatePlan } from './board-templates'

const MAX_AREAS = 8
const MAX_CARDS = 6
const AREA_GAP = 80
const PAD = 20
const LABEL = 50
const GAP = 20

const str = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.trim().slice(0, max) : ''
const strList = (value: unknown, maxItems: number, maxLen: number): string[] =>
  Array.isArray(value)
    ? value
        .map((item) => str(item, maxLen))
        .filter(Boolean)
        .slice(0, maxItems)
    : []

type Laid = { note?: BoardNote; role?: string; w: number; h: number }

function noteOf(raw: Record<string, unknown>): Laid | null {
  const kind = raw.kind
  const text = str(raw.text, 400)
  if (kind === 'kanban') {
    const columns = strList(raw.columns, 8, 20)
    const cols = columns.length >= 2 ? columns : ['할 일', '진행 중', '완료']
    const items = strList(raw.items, 12, 80).map((item) => ({
      id: newBoardId(),
      text: item,
      column: 0
    }))
    return {
      note: { kind: 'kanban', columns: cols, items },
      w: Math.max(480, cols.length * 170),
      h: 400
    }
  }
  if (kind === 'checklist') {
    const items = strList(raw.items, 15, 80).map((item) => ({ id: newBoardId(), text: item }))
    return { note: { kind: 'checklist', items }, w: 280, h: Math.min(520, 120 + items.length * 30) }
  }
  if (kind === 'web') {
    const url = str(raw.url, 400)
    // Only http(s) addresses; anything else starts empty so the user types one in.
    return {
      note: { kind: 'web', url: /^https?:\/\//.test(url) ? url : '', items: [] },
      w: 640,
      h: 480
    }
  }
  if (kind === 'window') {
    // A window card becomes a window place the user fills when the board is made.
    return { role: text.slice(0, 30) || '작업 창', w: 640, h: 400 }
  }
  if (kind === 'sticky' || kind === 'text') {
    return {
      note: { kind, text, items: [] },
      w: kind === 'sticky' ? 280 : 360,
      h: kind === 'sticky' ? 240 : 160
    }
  }
  return null
}

/** Turns the model's answer into areas side by side, cards stacked inside each; null when nothing usable came back. */
export function layoutAiBoard(raw: unknown): { name: string; plan: TemplatePlan } | null {
  if (!raw || typeof raw !== 'object') {
    return null
  }
  const answer = raw as Record<string, unknown>
  const rawAreas = Array.isArray(answer.areas) ? answer.areas.slice(0, MAX_AREAS) : []
  const plan: TemplatePlan = { areas: [], pieces: [], links: [], slots: [] }
  const firstPiece: number[] = []
  let x = 0
  for (const rawArea of rawAreas) {
    if (!rawArea || typeof rawArea !== 'object') {
      continue
    }
    const area = rawArea as Record<string, unknown>
    const cards = (Array.isArray(area.cards) ? area.cards : [])
      .slice(0, MAX_CARDS)
      .map((card) =>
        card && typeof card === 'object' ? noteOf(card as Record<string, unknown>) : null
      )
      .filter((card): card is NonNullable<typeof card> => card !== null)
    const width = Math.max(420, ...cards.map((card) => card.w)) + PAD * 2
    let y = LABEL
    const index = plan.areas.length
    firstPiece.push(plan.pieces.length)
    for (const card of cards) {
      const at = { x: x + PAD, y, w: card.w, h: card.h }
      if (card.note) {
        const piece: TemplatePiece = { area: index, note: card.note, at }
        plan.pieces.push(piece)
      } else {
        plan.slots?.push({
          area: index,
          role: card.role ?? '작업 창',
          agent: 'claude',
          at,
          prompt: ''
        })
      }
      y += card.h + GAP
    }
    plan.areas.push({
      name: str(area.name, 40) || `영역 ${index + 1}`,
      x,
      y: 0,
      w: width,
      h: Math.max(400, y + PAD)
    })
    x += width + AREA_GAP
  }
  if (plan.areas.length === 0) {
    return null
  }
  const links: TemplateLink[] = []
  for (const rawLink of Array.isArray(answer.links) ? answer.links.slice(0, 10) : []) {
    const link = rawLink as Record<string, unknown>
    const from = Number(link?.fromArea)
    const to = Number(link?.toArea)
    const rule = str(link?.rule, 300)
    // A link joins the first card of each area, and only when both areas have one.
    const fromPiece = firstPiece[from]
    const toPiece = firstPiece[to]
    if (
      rule &&
      from !== to &&
      plan.pieces[fromPiece]?.area === from &&
      plan.pieces[toPiece]?.area === to
    ) {
      links.push({ from: fromPiece, to: toPiece, rule })
    }
  }
  plan.links = links
  return { name: str(answer.name, 30) || '맞춤 보드', plan }
}
