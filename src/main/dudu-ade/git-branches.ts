import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { ipcMain } from 'electron'
import type { GitBranchInfo } from '../../shared/dudu-ade-code-board'
import { isRepoFolder } from './relay-files'

const run = promisify(execFile)
const FORMAT = [
  '%(refname:short)',
  '%(HEAD)',
  '%(upstream:short)',
  '%(upstream:track)',
  '%(subject)',
  '%(committerdate:unix)'
].join('%00')

/** Lines of `git for-each-ref` in FORMAT into branch rows. */
export function parseBranches(stdout: string): GitBranchInfo[] {
  return stdout
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [name, head, upstream, track, subject, at] = line.split('\0')
      return {
        name,
        current: head === '*',
        upstream: upstream || null,
        ahead: Number(/ahead (\d+)/.exec(track)?.[1] ?? 0),
        behind: Number(/behind (\d+)/.exec(track)?.[1] ?? 0),
        gone: track.includes('gone'),
        subject,
        at: Number(at) * 1000
      }
    })
}

export async function listBranches(repo: string): Promise<GitBranchInfo[]> {
  const { stdout } = await run(
    'git',
    ['for-each-ref', '--sort=-committerdate', '--count=60', `--format=${FORMAT}`, 'refs/heads'],
    {
      cwd: repo
    }
  )
  return parseBranches(stdout)
}

export function registerGitBranchesHandler(): void {
  ipcMain.handle('duduAde:gitBranches', (_event, repo: unknown) =>
    isRepoFolder(repo) ? listBranches(repo).catch(() => []) : []
  )
}
