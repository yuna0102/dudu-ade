import type { BoardLink } from './board-layout-state'

export type LinkLineStyle = NonNullable<BoardLink['lineStyle']>

/** Colors a line can take; the first is the default purple. */
export const LINK_COLORS: { value: string; label: string }[] = [
  { value: '#6E48E5', label: '보라' },
  { value: '#3B82F6', label: '파랑' },
  { value: '#10B981', label: '초록' },
  { value: '#F59E0B', label: '주황' },
  { value: '#EF4444', label: '빨강' },
  { value: '#94A3B8', label: '회색' }
]

export const LINK_STYLES: { value: LinkLineStyle; label: string }[] = [
  { value: 'solid', label: '실선' },
  { value: 'dashed', label: '긴 점선' },
  { value: 'dotted', label: '점선' }
]

export const linkColor = (link: Pick<BoardLink, 'color'> | undefined): string =>
  LINK_COLORS.some((c) => c.value === link?.color) ? link!.color! : LINK_COLORS[0].value

/** Dash pattern for a line style at a given unit (1 in the flow, 1/zoom on the board). */
export function linkDash(style: BoardLink['lineStyle'], unit = 1): string | undefined {
  if (style === 'dashed') {
    return `${10 * unit} ${6 * unit}`
  }
  if (style === 'dotted') {
    return `${2 * unit} ${5 * unit}`
  }
  return undefined
}
