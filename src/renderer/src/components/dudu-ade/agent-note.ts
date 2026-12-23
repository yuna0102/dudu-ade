import type { WorktreeStatus } from '@/lib/worktree-status'
import { askOf } from './ask-of'

const MAX = 240

const clean = (text: string | null | undefined): string => {
  // Control characters separate fields in the board's status string.
  // eslint-disable-next-line no-control-regex
  const line = (text ?? '').replace(/[\u0000-\u001f\s]+/g, ' ').trim()
  return line.length > MAX ? `${line.slice(0, MAX - 1)}…` : line
}

/** Question and choices of an AskUserQuestion call; null when it is not one. */
function askedQuestion(json: string | undefined): string | null {
  try {
    const parsed = JSON.parse(json ?? '') as {
      questions?: { question?: string; options?: { label?: string }[] }[]
    }
    const asked = (parsed.questions ?? []).flatMap(({ question, options }) =>
      question
        ? [`${question}${options?.length ? ` (${options.map((o) => o.label).join(' / ')})` : ''}`]
        : []
    )
    return asked.length > 0 ? asked.join(' ') : null
  } catch {
    return null
  }
}

export type AgentNoteSource = {
  prompt?: string | null
  toolName?: string | null
  toolInput?: string | null
  interactivePrompt?: string
  lastAssistantMessage?: string | null
}

/** One line on what a window asks, does or finished with, by its status. */
export function agentNote(
  entry: AgentNoteSource | undefined,
  status: WorktreeStatus | undefined
): string {
  if (!entry) {
    return ''
  }
  if (status === 'permission') {
    const question = askedQuestion(entry.interactivePrompt)
    if (question) {
      return clean(question)
    }
    return entry.toolName
      ? clean(`${entry.toolName} 실행을 허락할까요? ${entry.toolInput ?? ''}`)
      : clean(entry.lastAssistantMessage)
  }
  if (status === 'working' || status === 'monitoring') {
    return clean(entry.prompt)
  }
  const { lastAssistantMessage } = entry
  return clean(askOf(lastAssistantMessage) ?? lastAssistantMessage) || clean(entry.prompt)
}
