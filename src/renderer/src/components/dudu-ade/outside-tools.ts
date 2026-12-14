import { Chrome, Figma, Github, ListTodo, type LucideIcon } from 'lucide-react'
import type { AgentToolUse } from '../../../../shared/dudu-ade-code-board'

export const TOOL_META: Record<
  AgentToolUse['tool'],
  { label: string; icon: LucideIcon; tone: string }
> = {
  github: { label: 'GitHub', icon: Github, tone: 'border-zinc-300/60 text-zinc-200' },
  figma: { label: 'Figma', icon: Figma, tone: 'border-pink-400/70 text-pink-300' },
  chrome: { label: 'Chrome', icon: Chrome, tone: 'border-yellow-400/70 text-yellow-200' },
  linear: { label: 'Linear', icon: ListTodo, tone: 'border-indigo-400/70 text-indigo-300' }
}

export const TOOL_ORDER: AgentToolUse['tool'][] = ['github', 'figma', 'chrome', 'linear']

/** A tool call this recent counts as "in use now": its line in the flow moves. */
export const TOOL_LIVE_MS = 60_000

export const agoText = (at: number, now: number): string => {
  const sec = Math.max(0, Math.round((now - at) / 1000))
  return sec < 60
    ? `${sec}초 전`
    : sec < 3600
      ? `${Math.round(sec / 60)}분 전`
      : `${Math.round(sec / 3600)}시간 전`
}
