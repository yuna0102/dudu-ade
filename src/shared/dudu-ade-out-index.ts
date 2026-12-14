export type OutIndexEntry = {
  /** MMDD as written in the table, for newest-first order. */
  date: string
  section: string
  name: string
  artifactUrl: string | null
  /** Path of a local HTML page relative to the _out folder, when the row names one. */
  localHtml: string | null
  /** Same, for a row whose only local page is a Markdown document. */
  localMarkdown: string | null
  /** The folder the row's local cell names, which may hold an index.html. */
  localFolder: string | null
}

const ARTIFACT_URL = /https:\/\/claude\.ai\/(?:code\/)?artifact\/[\w-]+/
const HTML_FILE = /[\w.-]+\.html\b/

/** The row's local cell: a direct .html path, or a folder followed by "(page.html, ...)". Repo documents and other files have no preview. */
function localHtmlOf(cell: string): string | null {
  const path = /`([^`]+)`/.exec(cell)?.[1]?.trim()
  if (!path || path.includes('..') || path.startsWith('/') || path.startsWith('~')) {
    return null
  }
  if (path.endsWith('.html')) {
    return path
  }
  const page = path.endsWith('/')
    ? HTML_FILE.exec(cell.slice(cell.indexOf('`', cell.indexOf('`') + 1)))
    : null
  return page ? `${path}${page[0]}` : null
}

function localMarkdownOf(cell: string): string | null {
  const path = /`([^`]+)`/.exec(cell)?.[1]?.trim()
  return path &&
    path.endsWith('.md') &&
    !path.includes('..') &&
    !path.startsWith('/') &&
    !path.startsWith('~')
    ? path
    : null
}

function localFolderOf(cell: string): string | null {
  const path = /`([^`]+)`/.exec(cell)?.[1]?.trim()
  return path?.endsWith('/') &&
    !path.includes('..') &&
    !path.startsWith('/') &&
    !path.startsWith('~')
    ? path
    : null
}

/** The row for a card's address: the same one, or the one address it is the start of. Two matches decide nothing. */
export function findIndexEntry(
  url: string,
  entries: readonly OutIndexEntry[]
): OutIndexEntry | null {
  const exact = entries.find((entry) => entry.artifactUrl === url)
  if (exact) {
    return exact
  }
  const longer = entries.filter((entry) => entry.artifactUrl?.startsWith(url))
  return longer.length === 1 ? longer[0] : null
}

/** Local pages to try for a row, best first: a folder's index.html, then the page it names. */
export function localPageCandidates(entry: OutIndexEntry, outRoot: string): string[] {
  return [
    ...(entry.localFolder ? [`${entry.localFolder}index.html`] : []),
    ...(entry.localHtml ? [entry.localHtml] : [])
  ].map((path) => `${outRoot}/${path}`)
}

const DATE = /^(?:(\d{4})-(\d{1,2})-(\d{1,2})|(\d{1,2})\/(\d{1,2})|(\d{2})(\d{2}))(?=\s|$)\s*/

/** MMDD from 1211, 12/11 or 2026-12-11, and the text after it; null when the text does not start with a date. */
export function leadingDate(text: string): { date: string; rest: string } | null {
  const match = DATE.exec(text)
  if (!match) {
    return null
  }
  const month = match[2] ?? match[4] ?? match[6]
  const day = match[3] ?? match[5] ?? match[7]
  return {
    date: `${month.padStart(2, '0')}${day.padStart(2, '0')}`,
    rest: text.slice(match[0].length)
  }
}

/**
 * One dated line of the index: a table row (| date | name | link | local | memo |) or a list line
 * (- date name | link | local | memo). Anything else is null.
 */
function indexRow(
  line: string
): { date: string; name: string; link: string; local: string } | null {
  const trimmed = line.trim()
  if (trimmed.startsWith('|')) {
    const cells = trimmed.split('|').map((cell) => cell.trim())
    const dated = leadingDate(cells[1] ?? '')
    return cells.length >= 6 && dated && !dated.rest
      ? { date: dated.date, name: cells[2], link: cells[3], local: cells[4] }
      : null
  }
  if (!trimmed.startsWith('- ') || !trimmed.includes('|')) {
    return null
  }
  const cells = trimmed
    .slice(2)
    .split('|')
    .map((cell) => cell.trim())
  const dated = leadingDate(cells[0])
  return dated && dated.rest
    ? { date: dated.date, name: dated.rest, link: cells[1] ?? '', local: cells[2] ?? '' }
    : null
}

/** Reads the results table in _out/INDEX.md, newest first; anything that is not a dated row is skipped. */
export function parseOutIndex(text: string): OutIndexEntry[] {
  const entries: OutIndexEntry[] = []
  let section = ''
  for (const line of text.split('\n')) {
    if (line.startsWith('## ')) {
      section = line.slice(3).trim()
      continue
    }
    const row = indexRow(line)
    if (!row) {
      continue
    }
    entries.push({
      date: row.date,
      section,
      name: row.name,
      artifactUrl: ARTIFACT_URL.exec(row.link)?.[0] ?? null,
      localHtml: localHtmlOf(row.local),
      localMarkdown: localMarkdownOf(row.local),
      localFolder: localFolderOf(row.local)
    })
  }
  return entries
    .filter((entry) => entry.artifactUrl || entry.localHtml || entry.localMarkdown)
    .sort((a, b) => Number(b.date) - Number(a.date))
}

/** The artifact page published from a local page, by the table's own pairing of a row with its local file. */
export function artifactUrlForLocalPage(
  path: string,
  outRoot: string,
  entries: readonly OutIndexEntry[]
): string | null {
  return (
    entries.find((entry) => entry.artifactUrl && localPageCandidates(entry, outRoot).includes(path))
      ?.artifactUrl ?? null
  )
}
