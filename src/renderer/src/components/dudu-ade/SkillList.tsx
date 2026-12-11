import { useEffect, useMemo, useState } from 'react'
import { Loader2, Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { SKILL_CATEGORIES, type SkillSummary } from '../../../../shared/dudu-ade-skills'
import type { AgentInstructionFile } from '../../../../shared/dudu-ade-terminal-models'

/** The first sentence of a skill's own description, for skills with no Korean summary yet. */
export function firstSentence(text: string | undefined): string {
  const value = (text ?? '').trim()
  const end = value.search(/[.。!?](\s|$)/)
  return (end > 0 ? value.slice(0, end + 1) : value).slice(0, 120)
}

/** Skills that match every word of the query in their name, summary or description. */
export function filterSkills(
  files: readonly AgentInstructionFile[],
  summaries: Readonly<Record<string, SkillSummary>>,
  query: string
): AgentInstructionFile[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return files.filter((file) => {
    const hay =
      `${file.label} ${summaries[file.label]?.summary ?? ''} ${file.description ?? ''}`.toLowerCase()
    return words.every((word) => hay.includes(word))
  })
}

/** The search field at the top of the instruction and skill lists. */
export function SearchBox({
  value,
  onChange,
  placeholder
}: {
  value: string
  onChange: (value: string) => void
  placeholder: string
}): React.JSX.Element {
  return (
    <div className="mb-2 flex h-8 items-center gap-1.5 rounded-md border border-border px-2 focus-within:border-ring">
      <Search className="size-3.5 shrink-0 text-muted-foreground" />
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="min-w-0 flex-1 bg-transparent text-xs outline-none"
      />
    </div>
  )
}

/** Skills grouped by category, each with a one-line Korean summary, and a search box on top. */
export function SkillList({
  files,
  selectedPath,
  onSelect
}: {
  files: AgentInstructionFile[]
  selectedPath: string | null
  onSelect: (file: AgentInstructionFile) => void
}): React.JSX.Element {
  const [query, setQuery] = useState('')
  const [summaries, setSummaries] = useState<Record<string, SkillSummary>>({})
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let live = true
    void (window.api.shell.duduAdeSkillSummaries?.() ?? Promise.resolve({}))
      .then((found) => live && setSummaries(found))
      .catch(() => undefined)
      .finally(() => live && setLoading(false))
    return () => {
      live = false
    }
  }, [files.length])
  const sections = useMemo(() => {
    const shown = filterSkills(files, summaries, query)
    return SKILL_CATEGORIES.map((category) => ({
      category,
      items: shown.filter((file) => (summaries[file.label]?.category ?? '기타') === category)
    })).filter((section) => section.items.length > 0)
  }, [files, summaries, query])

  return (
    <>
      <div className="sticky top-0 z-10 mb-2 bg-background pb-1">
        <SearchBox value={query} onChange={setQuery} placeholder="스킬 이름이나 설명으로 검색" />
        {loading ? (
          <div className="mt-1 flex items-center gap-1 px-1 text-2xs text-muted-foreground">
            <Loader2 className="size-3 animate-spin" />
            한국어 설명을 준비하는 중입니다
          </div>
        ) : null}
      </div>
      {sections.length === 0 ? (
        <p className="px-2 text-xs text-muted-foreground">검색 결과가 없습니다</p>
      ) : null}
      {sections.map(({ category, items }) => (
        <div key={category} className="mb-3">
          <div className="px-2 pb-1 text-2xs font-semibold text-muted-foreground">
            {`${category} ${items.length}`}
          </div>
          {items.map((file) => (
            <button
              key={file.path}
              type="button"
              title={file.description ?? file.path}
              onClick={() => onSelect(file)}
              className={cn(
                'block w-full rounded-md px-2 py-1.5 text-left',
                selectedPath === file.path ? 'bg-accent' : 'hover:bg-accent/50'
              )}
            >
              <span className="block truncate text-xs font-medium">{file.label}</span>
              <span className="block truncate text-2xs text-muted-foreground">
                {summaries[file.label]?.summary ?? firstSentence(file.description)}
              </span>
            </button>
          ))}
        </div>
      ))}
    </>
  )
}
