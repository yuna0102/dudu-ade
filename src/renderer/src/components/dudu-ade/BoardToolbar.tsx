import {
  CheckSquare,
  Columns3,
  Eye,
  FolderPlus,
  GitBranch,
  Globe,
  LayoutGrid,
  LayoutTemplate,
  Maximize,
  Minus,
  Plus,
  RefreshCw,
  SquareTerminal,
  StickyNote,
  Type
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import type { BoardNoteKind, LayoutPreset } from './board-layout-state'
import { DUDU_ADE_COPY } from './dudu-ade-copy'

const NOTE_MENU: { kind: BoardNoteKind; label: string; icon: typeof StickyNote }[] = [
  { kind: 'sticky', label: '스티커 메모', icon: StickyNote },
  { kind: 'text', label: '텍스트', icon: Type },
  { kind: 'checklist', label: '체크리스트', icon: CheckSquare },
  { kind: 'kanban', label: '칸반', icon: Columns3 },
  { kind: 'web', label: '웹 타일 (localhost 미리보기)', icon: Globe },
  { kind: 'git', label: 'Git 상태 카드', icon: GitBranch }
]

const PRESETS: { preset: LayoutPreset; label: string }[] = [
  { preset: 'grid', label: DUDU_ADE_COPY.presetGrid },
  { preset: 'columns', label: DUDU_ADE_COPY.presetColumns },
  { preset: 'row', label: DUDU_ADE_COPY.presetRow }
]

export const ALL_WORKSPACES = '__all__'

/** Board controls: add menu (categories, terminals, cards), layout presets, workspace filter and zoom. */
export function BoardToolbar({
  zoom,
  offBoardTerminals,
  workspaces,
  workspaceFilter,
  onWorkspaceFilter,
  hasHidden,
  onShowHidden,
  onRefresh,
  onFit,
  onZoomBy,
  onCreateCategory,
  onAddTerminal,
  onAddNote,
  onPreset
}: {
  zoom: number
  offBoardTerminals: { key: string; title: string; workspace: string }[]
  workspaces: [string, string][]
  workspaceFilter: string
  onWorkspaceFilter: (value: string) => void
  hasHidden: boolean
  onShowHidden: () => void
  onRefresh: () => void
  onFit: () => void
  onZoomBy: (factor: number) => void
  onCreateCategory: () => void
  onAddTerminal: (key: string) => void
  onAddNote: (kind: BoardNoteKind) => void
  onPreset: (preset: LayoutPreset) => void
}): React.JSX.Element {
  return (
    <div
      className="absolute top-3 right-3 z-10 flex items-center gap-1 rounded-lg border border-border bg-card/95 p-1 shadow-xs"
      onPointerDown={(event) => event.stopPropagation()}
    >
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="xs">
            <Plus />
            {DUDU_ADE_COPY.add}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuItem
            onSelect={onCreateCategory}
          >
            <FolderPlus />
            {DUDU_ADE_COPY.newCategory}
          </DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger disabled={offBoardTerminals.length === 0}>
              <SquareTerminal />
              {`${DUDU_ADE_COPY.addTerminal} ${offBoardTerminals.length}`}
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="max-h-80 w-64 overflow-y-auto">
              {offBoardTerminals.map((terminal) => (
                <DropdownMenuItem key={terminal.key} onSelect={() => onAddTerminal(terminal.key)}>
                  <span className="truncate">{terminal.title}</span>
                  <span className="ml-auto truncate text-2xs text-muted-foreground">
                    {terminal.workspace}
                  </span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-2xs text-muted-foreground">{DUDU_ADE_COPY.cards}</DropdownMenuLabel>
          {NOTE_MENU.map(({ kind, label, icon: Icon }) => (
            <DropdownMenuItem
              key={kind}
              onSelect={() => onAddNote(kind)}
            >
              <Icon />
              {label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-xs" aria-label={DUDU_ADE_COPY.layoutPresets} title={DUDU_ADE_COPY.layoutPresets}>
            <LayoutTemplate />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel className="text-2xs text-muted-foreground">{DUDU_ADE_COPY.layoutPresets}</DropdownMenuLabel>
          {PRESETS.map(({ preset, label }) => (
            <DropdownMenuItem key={preset} onSelect={() => onPreset(preset)}>
              <LayoutGrid />
              {label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <select
        className="h-6 max-w-36 rounded-md border border-border bg-background px-1.5 text-xs"
        value={workspaceFilter}
        onChange={(event) => onWorkspaceFilter(event.target.value)}
        aria-label={DUDU_ADE_COPY.allWorkspaces}
      >
        <option value={ALL_WORKSPACES}>{DUDU_ADE_COPY.allWorkspaces}</option>
        {workspaces.map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
      {hasHidden ? (
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={DUDU_ADE_COPY.showHidden}
          title={DUDU_ADE_COPY.showHidden}
          onClick={onShowHidden}
        >
          <Eye />
        </Button>
      ) : null}
      <Button variant="ghost" size="icon-xs" aria-label={DUDU_ADE_COPY.refresh} title={DUDU_ADE_COPY.refresh} onClick={onRefresh}>
        <RefreshCw />
      </Button>
      <Button variant="ghost" size="icon-xs" aria-label={DUDU_ADE_COPY.fitAll} title={DUDU_ADE_COPY.fitAll} onClick={onFit}>
        <Maximize />
      </Button>
      <Button variant="ghost" size="icon-xs" aria-label={DUDU_ADE_COPY.zoomOut} title={DUDU_ADE_COPY.zoomOut} onClick={() => onZoomBy(1 / 1.2)}>
        <Minus />
      </Button>
      <button
        type="button"
        className="w-11 text-center text-2xs text-muted-foreground tabular-nums hover:text-foreground"
        title={DUDU_ADE_COPY.zoomReset}
        onClick={() => onZoomBy(1 / zoom)}
      >
        {Math.round(zoom * 100)}%
      </button>
      <Button variant="ghost" size="icon-xs" aria-label={DUDU_ADE_COPY.zoomIn} title={DUDU_ADE_COPY.zoomIn} onClick={() => onZoomBy(1.2)}>
        <Plus />
      </Button>
    </div>
  )
}
