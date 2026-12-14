import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { stat } from 'node:fs/promises'
import { isAbsolute, join, resolve } from 'node:path'
import { ipcMain } from 'electron'
import type { GitGraph, GitGraphCommit, GitGraphPr } from '../../shared/dudu-ade-code-board'

export const GRAPH_COMMITS = 100
const SEP = '\x1f'
const PR_CACHE_MS = 60_000
const prCache = new Map<string, { at: number; prs: GitGraphPr[] }>()

function run(command: string, args: string[], cwd: string, timeout: number): Promise<string> {
  return new Promise((resolvePromise, reject) => {
    const child = execFile(
      command,
      args,
      { cwd, timeout, maxBuffer: 8 * 1024 * 1024 },
      (error, out) => (error ? reject(error) : resolvePromise(out))
    )
    child.stdin?.end()
  })
}

/** `git log` lines (hash, parents, refs, subject, author, time) as commits; malformed lines drop out. */
export function parseGitLog(text: string): GitGraphCommit[] {
  return text.split('\n').flatMap((line) => {
    const [hash, parents, refs, subject, author, at] = line.split(SEP)
    if (!hash || !/^[0-9a-f]{7,64}$/.test(hash)) {
      return []
    }
    return [
      {
        hash,
        parents: parents ? parents.split(' ').filter(Boolean) : [],
        refs: refs
          ? refs
              .split(', ')
              .map((ref) => ref.replace(/^HEAD -> /, '').replace(/^tag: /, '#'))
              .filter((ref) => ref && ref !== 'HEAD' && !ref.endsWith('/HEAD'))
          : [],
        subject: subject ?? '',
        author: author ?? '',
        at: Number(at) * 1000
      }
    ]
  })
}

/** `gh pr list` JSON as the few facts the graph shows. */
export function parsePrs(raw: unknown): GitGraphPr[] {
  return (Array.isArray(raw) ? raw : []).flatMap((item) => {
    const pr = item as {
      number?: unknown
      headRefName?: unknown
      state?: unknown
      reviewDecision?: unknown
      statusCheckRollup?: { conclusion?: unknown; status?: unknown; state?: unknown }[]
    }
    if (typeof pr.number !== 'number' || typeof pr.headRefName !== 'string') {
      return []
    }
    const checks = Array.isArray(pr.statusCheckRollup) ? pr.statusCheckRollup : []
    const states = checks.map((check) =>
      String(check.conclusion ?? check.state ?? check.status ?? '').toUpperCase()
    )
    return [
      {
        number: pr.number,
        branch: pr.headRefName,
        state: pr.state === 'MERGED' || pr.state === 'CLOSED' ? pr.state : 'OPEN',
        review:
          typeof pr.reviewDecision === 'string' && pr.reviewDecision ? pr.reviewDecision : null,
        checks:
          states.length === 0
            ? null
            : states.some((s) => ['FAILURE', 'ERROR', 'CANCELLED', 'TIMED_OUT'].includes(s))
              ? 'fail'
              : states.some((s) => ['PENDING', 'IN_PROGRESS', 'QUEUED', 'EXPECTED', ''].includes(s))
                ? 'running'
                : 'pass'
      }
    ]
  })
}

const PR_WAIT_MS = 2_500
const prLoads = new Map<string, Promise<GitGraphPr[]>>()

/** PRs without holding up the history: a slow gh answer fills the cache for the next refresh. */
async function readPrs(repo: string): Promise<GitGraphPr[]> {
  const cached = prCache.get(repo)
  if (cached && Date.now() - cached.at < PR_CACHE_MS) {
    return cached.prs
  }
  let load = prLoads.get(repo)
  if (!load) {
    load = fetchPrs(repo).finally(() => prLoads.delete(repo))
    prLoads.set(repo, load)
  }
  const timeout = new Promise<GitGraphPr[]>((resolve) =>
    setTimeout(() => resolve(cached?.prs ?? []), PR_WAIT_MS)
  )
  return Promise.race([load, timeout])
}

async function fetchPrs(repo: string): Promise<GitGraphPr[]> {
  // A packaged app does not get the shell's PATH, so look where gh is usually installed.
  const gh = ['/opt/homebrew/bin/gh', '/usr/local/bin/gh'].find((path) => existsSync(path))
  const prs = await run(
    gh ?? 'gh',
    [
      'pr',
      'list',
      '--state',
      'all',
      '--limit',
      '40',
      '--json',
      'number,headRefName,state,reviewDecision,statusCheckRollup'
    ],
    repo,
    15_000
  )
    .then((out) => parsePrs(JSON.parse(out)))
    .catch(() => [] as GitGraphPr[])
  prCache.set(repo, { at: Date.now(), prs })
  return prs
}

/** The repository's recent history across all branches, plus its PRs when gh is signed in. */
export async function readGitGraph(repo: unknown): Promise<GitGraph> {
  if (typeof repo !== 'string' || !isAbsolute(repo) || resolve(repo) !== repo) {
    return { error: '저장소 경로가 올바르지 않습니다' }
  }
  if (!(await stat(join(repo, '.git')).catch(() => null))) {
    return { error: 'Git 저장소가 아닙니다' }
  }
  try {
    const log = await run(
      'git',
      [
        'log',
        '--all',
        '--date-order',
        '-n',
        String(GRAPH_COMMITS),
        `--format=%H${SEP}%P${SEP}%D${SEP}%s${SEP}%an${SEP}%at`
      ],
      repo,
      15_000
    )
    return { commits: parseGitLog(log), prs: await readPrs(repo) }
  } catch {
    return { error: 'Git 기록을 읽지 못했습니다' }
  }
}

export function registerGitGraphHandler(): void {
  ipcMain.handle('duduAde:gitGraph', (_event, repo: unknown) => readGitGraph(repo))
}
