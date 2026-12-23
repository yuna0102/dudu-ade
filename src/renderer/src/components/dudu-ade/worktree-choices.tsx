import { useMemo } from 'react'
import { useAppStore } from '@/store'

export type WorktreeChoice = {
  id: string
  path: string
  repo: string
  branch: string
  /** "repo / branch", what a single-line list shows. */
  label: string
}

type RepoLike = { id: string; displayName: string; path: string }
type WorktreeLike = {
  id: string
  repoId: string
  path: string
  displayName: string
  branch?: string | null
  isMainWorktree?: boolean
}

/** Every workspace named by its repository and branch, grouped by repository, main checkout first. */
export function worktreeChoices(
  repos: readonly RepoLike[],
  worktreesByRepo: Readonly<Record<string, readonly WorktreeLike[]>>
): WorktreeChoice[] {
  const repoName = new Map(
    repos.map((repo) => [repo.id, repo.displayName || repo.path.split('/').pop() || repo.id])
  )
  const choices = Object.entries(worktreesByRepo).flatMap(([repoId, worktrees]) =>
    [...worktrees]
      .sort((a, b) => Number(b.isMainWorktree ?? false) - Number(a.isMainWorktree ?? false))
      .map((worktree) => {
        const repo = repoName.get(repoId) ?? worktree.path.split('/').at(-2) ?? repoId
        const branch = (
          worktree.branch ||
          worktree.displayName ||
          worktree.path.split('/').pop() ||
          ''
        ).replace(/^refs\/heads\//, '')
        return {
          id: worktree.id,
          path: worktree.path,
          repo,
          branch,
          label: branch === repo ? repo : `${repo} / ${branch}`
        }
      })
  )
  // Two checkouts of one branch in a repo are told apart by their folder.
  return choices.map((choice) =>
    choices.filter((other) => other.label === choice.label).length > 1
      ? { ...choice, label: `${choice.label} (${choice.path.split('/').pop()})` }
      : choice
  )
}

export function useWorktreeChoices(): WorktreeChoice[] {
  const repos = useAppStore((s) => s.repos)
  const worktreesByRepo = useAppStore((s) => s.worktreesByRepo)
  return useMemo(() => worktreeChoices(repos, worktreesByRepo), [repos, worktreesByRepo])
}

/** Options grouped under each repository's name, for a native select. */
export function WorktreeOptions({
  choices,
  value
}: {
  choices: readonly WorktreeChoice[]
  value: (choice: WorktreeChoice) => string
}): React.JSX.Element {
  const repos = [...new Set(choices.map((choice) => choice.repo))]
  return (
    <>
      {repos.map((repo) => (
        <optgroup key={repo} label={repo}>
          {choices
            .filter((choice) => choice.repo === repo)
            .map((choice) => (
              <option key={choice.id} value={value(choice)}>
                {choice.label}
              </option>
            ))}
        </optgroup>
      ))}
    </>
  )
}
