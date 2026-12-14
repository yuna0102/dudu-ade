import { useEffect, useState } from 'react'
import type { AgentInstructionFile } from '../../../../shared/dudu-ade-terminal-models'
import { scoreInstruction, type InstructionScore } from './instruction-score'

/** Scores of the listed instruction files, read once per file version (mtime); refresh(path) reads one again. */
export function useInstructionScores(files: readonly AgentInstructionFile[]): {
  scores: Map<string, InstructionScore>
  refresh: (path: string) => Promise<void>
} {
  const [scores, setScores] = useState(
    () => new Map<string, InstructionScore & { mtime?: number }>()
  )
  const read = async (path: string): Promise<void> => {
    const result = await window.api.shell.duduAdeReadInstruction?.(path).catch(() => null)
    if (result?.status === 'ok') {
      setScores((prev) =>
        new Map(prev).set(path, { ...scoreInstruction(result.content), mtime: result.mtime })
      )
    }
  }
  const key = files.map((file) => `${file.path}@${file.mtime ?? ''}`).join('|')
  useEffect(() => {
    for (const file of files) {
      if (file.exists !== false && scores.get(file.path)?.mtime !== file.mtime) {
        void read(file.path)
      }
    }
    // Re-run only when the list or a file's version changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return { scores, refresh: read }
}
