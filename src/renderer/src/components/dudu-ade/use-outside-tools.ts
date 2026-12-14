import { useEffect, useState } from 'react'
import type { AgentToolUse, GitGraphPr } from '../../../../shared/dudu-ade-code-board'

const TOOL_POLL_MS = 10_000
const PR_POLL_MS = 30_000

/** Outside-tool calls of every Claude window, refreshed while the window is shown. */
export function useToolUses(): AgentToolUse[] {
  const [uses, setUses] = useState<AgentToolUse[]>([])
  useEffect(() => {
    let cancelled = false
    const load = (): void => {
      if (!document.hidden) {
        void window.api.shell
          .duduAdeAgentToolUses?.()
          .then((next) => !cancelled && setUses(next))
          .catch(() => undefined)
      }
    }
    load()
    const timer = setInterval(load, TOOL_POLL_MS)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [])
  return uses
}

export type PrState = {
  branch: string | null
  pr: GitGraphPr | null
  label: string
  tone: 'run' | 'ok' | 'bad' | 'idle'
}

/** One line for a pull request: CI running, failed, changes asked, waiting for review, ready to merge, merged. */
export function prLabel(pr: GitGraphPr | null): Pick<PrState, 'label' | 'tone'> {
  if (!pr) {
    return { label: 'PR 없음', tone: 'idle' }
  }
  if (pr.state === 'MERGED') {
    return { label: `PR #${pr.number} 병합됨`, tone: 'ok' }
  }
  if (pr.state === 'CLOSED') {
    return { label: `PR #${pr.number} 닫힘`, tone: 'idle' }
  }
  if (pr.checks === 'running') {
    return { label: `PR #${pr.number} CI 검사 중`, tone: 'run' }
  }
  if (pr.checks === 'fail') {
    return { label: `PR #${pr.number} CI 실패`, tone: 'bad' }
  }
  if (pr.review === 'CHANGES_REQUESTED') {
    return { label: `PR #${pr.number} 수정 요청`, tone: 'bad' }
  }
  if (pr.review === 'APPROVED') {
    return { label: `PR #${pr.number} merge 준비 완료`, tone: 'ok' }
  }
  return { label: `PR #${pr.number} 리뷰 대기`, tone: 'run' }
}

/** The pull request of the branch checked out in a repo folder, from the same source as the Git flow card. */
export function usePrState(repoPath: string | undefined): PrState {
  const [state, setState] = useState<PrState>({
    branch: null,
    pr: null,
    label: 'PR 확인 중',
    tone: 'idle'
  })
  useEffect(() => {
    if (!repoPath) {
      return
    }
    let cancelled = false
    const load = (): void => {
      if (document.hidden) {
        return
      }
      void window.api.shell
        .duduAdeGitGraph?.(repoPath)
        .then((graph) => {
          if (cancelled || 'error' in graph) {
            return
          }
          const head = graph.commits[0]?.refs.find((ref) => ref.startsWith('HEAD -> '))
          const branch = head ? head.slice('HEAD -> '.length) : null
          const pr = graph.prs.find((p) => p.branch === branch) ?? null
          setState({ branch, pr, ...prLabel(pr) })
        })
        .catch(() => undefined)
    }
    load()
    const timer = setInterval(load, PR_POLL_MS)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [repoPath])
  return state
}
