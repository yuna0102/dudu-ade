import { InstructionScorePanel } from './InstructionScorePanel'
import { scoreTone, type InstructionScore } from './instruction-score'
import { useInstructionScores } from './use-instruction-scores'
import { useCallback, useEffect, useState } from 'react'
import { Check, Pencil, Plus, RefreshCw, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import CommentMarkdown from '@/components/sidebar/CommentMarkdown'
import { cn } from '@/lib/utils'
import { useAppStore } from '@/store'
import type {
  AgentInstructionFile,
  AgentInstructionGroup,
  AgentToolStatus
} from '../../../../shared/dudu-ade-terminal-models'
import { AGENTS_COPY } from './agents-copy'
import { limitsLine } from './AgentControls'
import { useDuduAdeStore } from './dudu-ade-store'
import { SearchBox, SkillList } from './SkillList'

const GROUP_ORDER: AgentInstructionGroup[] = ['common', 'claude', 'codex', 'antigravity', 'grok']

export function openAccountSettings(): void {
  const store = useAppStore.getState()
  store.openSettingsTarget({ pane: 'accounts', repoId: null })
  store.openSettingsPage()
}

/** The 에이전트 panel body; the tab comes from the sidebar group. */
export function AgentsPanel(): React.JSX.Element {
  const tab = useDuduAdeStore((s) => s.agentsTab)
  if (tab === 'instructions') {
    return <FileBrowser load={() => window.api.shell.duduAdeAgentInstructions?.()} grouped />
  }
  if (tab === 'skills') {
    return <FileBrowser load={() => window.api.shell.duduAdeAgentSkills?.()} grouped={false} />
  }
  return <Dashboard />
}

function Dashboard(): React.JSX.Element {
  const [tools, setTools] = useState<AgentToolStatus[]>([])
  const models = useDuduAdeStore((s) => s.terminalModels)
  const rateLimits = useAppStore((s) => s.rateLimits)
  useEffect(() => {
    void window.api.shell.duduAdeAgentTools?.().then((found) => setTools(found ?? []))
  }, [])
  const windows = Object.values(models).filter((entry) => entry.model)
  return (
    <div className="h-full overflow-auto scrollbar-sleek p-6">
      <div className="mx-auto flex max-w-4xl flex-col gap-6">
        <section>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold">{AGENTS_COPY.tools}</h2>
            <Button size="xs" variant="outline" onClick={openAccountSettings}>
              <Plus />
              {AGENTS_COPY.connectHint}
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            {tools.map((tool) => (
              <div key={tool.agent} className="rounded-lg border border-border p-3">
                <div className="text-sm font-medium">{AGENTS_COPY.groups[tool.agent]}</div>
                <div className="mt-1 font-mono text-2xs text-muted-foreground">{tool.command}</div>
                <div
                  className={cn(
                    'mt-2 text-xs',
                    tool.installed ? 'text-emerald-500' : 'text-muted-foreground'
                  )}
                >
                  {tool.installed ? AGENTS_COPY.installed : AGENTS_COPY.notInstalled}
                </div>
                <div className="mt-1 text-2xs text-muted-foreground">
                  {AGENTS_COPY.usage}: {limitsLine(rateLimits[tool.agent])}
                </div>
              </div>
            ))}
          </div>
        </section>
        <section>
          <h2 className="mb-2 text-sm font-semibold">{AGENTS_COPY.windows}</h2>
          {windows.length === 0 ? (
            <div className="text-xs text-muted-foreground">{AGENTS_COPY.noWindows}</div>
          ) : (
            <div className="divide-y divide-border rounded-lg border border-border">
              {windows.map((entry, index) => (
                <div
                  key={entry.sessionId ?? index}
                  className="flex items-center gap-3 px-3 py-2 text-xs"
                >
                  <span className="min-w-0 flex-1 truncate">
                    {entry.name ?? entry.sessionId?.slice(0, 8)}
                  </span>
                  <span className="font-mono">{entry.model}</span>
                  <span className="w-16 text-right text-muted-foreground">
                    {entry.effort ?? ''}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
        <p className="text-xs text-muted-foreground">{AGENTS_COPY.usageLater}</p>
      </div>
    </div>
  )
}

function FileBrowser({
  load,
  grouped
}: {
  load: () => Promise<AgentInstructionFile[] | undefined> | undefined
  grouped: boolean
}): React.JSX.Element {
  const [files, setFiles] = useState<AgentInstructionFile[]>([])
  const [selected, setSelected] = useState<AgentInstructionFile | null>(null)
  const refresh = useCallback(() => {
    void load()?.then((found) => setFiles(found ?? []))
  }, [load])
  // load is a fresh arrow each render; list once per mount.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(refresh, [])
  const { scores, refresh: rescore } = useInstructionScores(grouped ? files : [])
  const [query, setQuery] = useState('')
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const matches = (file: AgentInstructionFile): boolean => {
    const hay = `${file.label} ${file.path} ${file.description ?? ''}`.toLowerCase()
    return words.every((word) => hay.includes(word))
  }
  const sections = grouped
    ? GROUP_ORDER.map((group) => ({
        group,
        items: files.filter((file) => file.group === group && matches(file))
      }))
    : []
  return (
    <div className="flex h-full min-h-0">
      <div className="w-80 shrink-0 overflow-auto scrollbar-sleek border-r border-border p-2">
        {grouped ? (
          <SearchBox value={query} onChange={setQuery} placeholder="지침 이름이나 경로로 검색" />
        ) : null}
        {grouped && sections.every((section) => section.items.length === 0) ? (
          <p className="px-2 text-xs text-muted-foreground">검색 결과가 없습니다</p>
        ) : null}
        {!grouped ? (
          <SkillList files={files} selectedPath={selected?.path ?? null} onSelect={setSelected} />
        ) : null}
        {sections.map(({ group, items }) =>
          items.length === 0 ? null : (
            <div key={group} className="mb-3">
              <div className="px-2 pb-1 text-2xs font-semibold text-muted-foreground">
                {AGENTS_COPY.groups[group]}
              </div>
              {items.map((file) => (
                <button
                  key={file.path}
                  type="button"
                  title={file.description ?? file.path}
                  onClick={() => setSelected(file)}
                  className={cn(
                    'flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs',
                    selected?.path === file.path ? 'bg-accent' : 'hover:bg-accent/50',
                    file.exists === false && 'text-muted-foreground italic'
                  )}
                >
                  <span className="min-w-0 flex-1 truncate">{file.label}</span>
                  {file.mtime ? (
                    <span
                      className="shrink-0 text-2xs text-muted-foreground"
                      title={`최근 수정 ${new Date(file.mtime).toLocaleString('ko-KR')}`}
                    >
                      {new Date(file.mtime).toLocaleDateString('ko-KR', {
                        month: 'numeric',
                        day: 'numeric'
                      })}
                    </span>
                  ) : null}
                  {scores.get(file.path) ? (
                    <span
                      className={cn(
                        'shrink-0 rounded-full px-1.5 text-2xs font-semibold',
                        scoreTone(scores.get(file.path)!.score)
                      )}
                      title="지침 점수(크기, 반복, 정리 상태). 열어서 새로고침을 누르면 이유가 보입니다"
                    >
                      {scores.get(file.path)!.score}
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          )
        )}
        {!grouped ? (
          <Button
            size="xs"
            variant="ghost"
            className="mt-2 w-full"
            onClick={() => useAppStore.getState().openSkillsPage()}
          >
            {AGENTS_COPY.openAllSkills}
          </Button>
        ) : null}
      </div>
      <div className="min-w-0 flex-1">
        {selected ? (
          <InstructionEditor
            key={selected.path}
            file={selected}
            onSaved={refresh}
            score={grouped ? scores.get(selected.path) : undefined}
            onRescore={grouped ? () => void rescore(selected.path) : undefined}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
            {AGENTS_COPY.pick}
          </div>
        )}
      </div>
    </div>
  )
}

type Notice = 'saved' | 'conflict' | 'missing' | 'denied' | null

/** Rendered view; the pencil switches to a text editor that saves only when the file is unchanged on disk. */
function InstructionEditor({
  file,
  onSaved,
  score,
  onRescore
}: {
  file: AgentInstructionFile
  onSaved: () => void
  score?: InstructionScore
  onRescore?: () => void
}): React.JSX.Element {
  const [content, setContent] = useState<string | null>(null)
  const [mtime, setMtime] = useState<number | null>(null)
  const [draft, setDraft] = useState<string | null>(null)
  const [notice, setNotice] = useState<Notice>(null)

  const read = useCallback(async () => {
    const result = await window.api.shell.duduAdeReadInstruction?.(file.path)
    if (result?.status === 'ok') {
      setContent(result.content)
      setMtime(result.mtime)
    } else if (result?.status === 'missing') {
      setContent('')
      setMtime(null)
    } else if (result) {
      setNotice('denied')
    }
  }, [file.path])
  useEffect(() => {
    void read()
  }, [read])

  const save = async (): Promise<void> => {
    if (draft === null) {
      return
    }
    const result = await window.api.shell.duduAdeWriteInstruction?.({
      path: file.path,
      content: draft,
      expectedMtime: mtime
    })
    if (result?.status === 'ok') {
      setContent(draft)
      setMtime(result.mtime)
      setDraft(null)
      setNotice('saved')
      onSaved()
    } else if (result) {
      setNotice(result.status)
    }
  }

  const editing = draft !== null
  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center gap-2 border-b border-border px-3 py-1.5">
        <span className="min-w-0 flex-1 truncate font-mono text-2xs text-muted-foreground">
          {file.path}
        </span>
        {notice ? (
          <span
            className={cn('text-2xs', notice === 'saved' ? 'text-emerald-500' : 'text-destructive')}
          >
            {AGENTS_COPY[notice]}
          </span>
        ) : null}
        {editing ? (
          <>
            <Button size="xs" onClick={() => void save()}>
              <Check />
              {AGENTS_COPY.save}
            </Button>
            <Button size="xs" variant="ghost" onClick={() => setDraft(null)}>
              <X />
              {AGENTS_COPY.cancel}
            </Button>
          </>
        ) : (
          <>
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={AGENTS_COPY.reload}
              title={AGENTS_COPY.reload}
              onClick={() => {
                setNotice(null)
                void read()
                onRescore?.()
              }}
            >
              <RefreshCw />
            </Button>
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={AGENTS_COPY.edit}
              title={AGENTS_COPY.edit}
              disabled={content === null || notice === 'denied'}
              onClick={() => {
                setNotice(null)
                setDraft(content ?? '')
              }}
            >
              <Pencil />
            </Button>
          </>
        )}
      </div>
      {score && !editing ? (
        <InstructionScorePanel result={score} updatedAt={mtime ?? undefined} />
      ) : null}
      <div className="min-h-0 flex-1 overflow-auto scrollbar-sleek">
        {editing ? (
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            spellCheck={false}
            className="h-full w-full resize-none bg-transparent p-4 font-mono text-xs outline-none"
          />
        ) : content === '' && mtime === null ? (
          <div className="p-6 text-xs text-muted-foreground">{AGENTS_COPY.notCreated}</div>
        ) : (
          <div className="p-6 text-sm">
            <CommentMarkdown content={content ?? ''} variant="document" />
          </div>
        )}
      </div>
    </div>
  )
}
