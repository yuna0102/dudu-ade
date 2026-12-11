import type { BoardNote } from './board-layout-state'
import type { TemplatePlan } from './board-templates'

const NOTE_FILL: Partial<Record<BoardNote['kind'], string>> = {
  sticky: '#e9d98a',
  git: '#1f2a26',
  web: '#24262d',
  kanban: '#22242a'
}

/** A small drawing of a template, made from its own areas, cards and window places, so new templates draw themselves. */
export function BoardTemplatePreview({
  plan,
  filled,
  showLabels = false,
  className
}: {
  plan: TemplatePlan
  /** Per window place: the window going there, or null to show the place's role. */
  filled?: (string | null)[]
  showLabels?: boolean
  className?: string
}): React.JSX.Element {
  const slots = plan.slots ?? []
  const rects = [...plan.areas, ...plan.pieces.map((piece) => piece.at), ...slots.map((s) => s.at)]
  if (rects.length === 0) {
    return (
      <svg viewBox="0 0 160 100" className={className} role="img" aria-label="빈 캔버스">
        <rect
          x="8"
          y="8"
          width="144"
          height="84"
          rx="6"
          fill="none"
          stroke="#3a3d46"
          strokeDasharray="4 4"
        />
        <text x="80" y="54" fill="#6f7380" fontSize="9" textAnchor="middle">
          빈 캔버스
        </text>
      </svg>
    )
  }
  const minX = Math.min(...rects.map((rect) => rect.x))
  const minY = Math.min(...rects.map((rect) => rect.y))
  const w = Math.max(...rects.map((rect) => rect.x + rect.w)) - minX
  const h = Math.max(...rects.map((rect) => rect.y + rect.h)) - minY
  const pad = Math.max(w, h) * 0.04
  const unit = Math.max(w, h)
  const font = unit * (showLabels ? 0.022 : 0.034)
  return (
    <svg
      viewBox={`${minX - pad} ${minY - pad} ${w + pad * 2} ${h + pad * 2}`}
      preserveAspectRatio="xMidYMid meet"
      className={className}
      role="img"
      aria-label="레이아웃 미리보기"
    >
      {plan.areas.map((area, index) => (
        <g key={`a${index}`}>
          <rect
            x={area.x}
            y={area.y}
            width={area.w}
            height={area.h}
            rx={unit * 0.008}
            fill="rgba(139,108,240,0.08)"
            stroke="rgba(139,108,240,0.5)"
            strokeWidth={unit * 0.002}
          />
          {showLabels ? (
            <text x={area.x + unit * 0.008} y={area.y + font * 1.3} fill="#a993f5" fontSize={font}>
              {area.name}
            </text>
          ) : null}
        </g>
      ))}
      {plan.pieces.map((piece, index) => {
        const { x, y, w: pw, h: ph } = piece.at
        const kind = piece.note.kind
        const columns = kind === 'kanban' ? (piece.note.columns?.length ?? 3) : 0
        return (
          <g key={`p${index}`}>
            <rect
              x={x}
              y={y}
              width={pw}
              height={ph}
              rx={unit * 0.005}
              fill={NOTE_FILL[kind] ?? '#2a2c33'}
              stroke="#3a3d46"
              strokeWidth={unit * 0.0015}
            />
            {Array.from({ length: Math.max(0, columns - 1) }, (_, col) => (
              <line
                key={col}
                x1={x + (pw * (col + 1)) / columns}
                x2={x + (pw * (col + 1)) / columns}
                y1={y + ph * 0.06}
                y2={y + ph * 0.94}
                stroke="#3a3d46"
                strokeWidth={unit * 0.0015}
              />
            ))}
            {kind === 'text' || kind === 'checklist'
              ? [0, 1, 2].map((line) => (
                  <rect
                    key={line}
                    x={x + pw * 0.1}
                    y={y + ph * (0.22 + line * 0.22)}
                    width={pw * (line === 2 ? 0.45 : 0.8)}
                    height={ph * 0.06}
                    fill="#4a4d57"
                  />
                ))
              : null}
          </g>
        )
      })}
      {slots.map((slot, index) => {
        const name = filled?.[index] ?? null
        const { x, y, w: sw, h: sh } = slot.at
        return (
          <g key={`s${index}`}>
            <rect
              x={x}
              y={y}
              width={sw}
              height={sh}
              rx={unit * 0.006}
              fill={name ? '#1b1d22' : 'none'}
              stroke={name ? '#5d5f69' : '#7a7d88'}
              strokeDasharray={name ? undefined : `${unit * 0.008} ${unit * 0.006}`}
              strokeWidth={unit * 0.0025}
            />
            <text
              x={x + sw / 2}
              y={y + sh / 2}
              fill={name ? '#e8e8ec' : '#8d9099'}
              fontSize={font * 1.1}
              textAnchor="middle"
              dominantBaseline="middle"
            >
              {name ?? `+ ${slot.role}`}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
