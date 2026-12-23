import { newAgentLaunchRequestId } from '@/lib/agent-launch-request-id'
import { launchAgentInNewTab } from '@/lib/launch-agent-in-new-tab'
import { requestBackgroundTerminalWorktreeMount } from '@/components/terminal/background-terminal-worktree-mount'
import { useAppStore } from '@/store'
import type { SlotAgent } from './board-templates'

const shellQuote = (value: string): string => `'${value.replace(/'/g, `'\\''`)}'`

/** Builds safe CLI flags per agent so Claude, Antigravity (`agy`) and Codex honour chosen model and effort. */
export function buildAgentLaunchFlags(args: {
  agent: SlotAgent
  model?: string
  effort?: string
  name: string
}): string {
  const model = args.model?.trim()
  const effort = args.effort?.trim()
  if (args.agent === 'claude') {
    return [
      `-n ${shellQuote(args.name)}`,
      model ? `--model ${shellQuote(model)}` : '',
      effort ? `--effort ${shellQuote(effort)}` : ''
    ]
      .filter(Boolean)
      .join(' ')
  }
  if (args.agent === 'antigravity') {
    return [
      model ? `--model ${shellQuote(model)}` : '',
      effort ? `--effort ${shellQuote(effort)}` : ''
    ]
      .filter(Boolean)
      .join(' ')
  }
  if (args.agent === 'codex') {
    return model ? `--model ${shellQuote(model)}` : ''
  }
  return ''
}

/** Opens an agent in a new terminal tab named after its role; the prompt is typed once the agent is ready. */
export function launchAgentWindow(args: {
  agent: SlotAgent
  model: string
  effort?: string
  worktreeId: string
  name: string
  prompt: string
}): string | null {
  const flags = buildAgentLaunchFlags(args)
  const result = launchAgentInNewTab({
    requestId: newAgentLaunchRequestId(),
    agent: args.agent,
    worktreeId: args.worktreeId,
    prompt: args.prompt.trim() || undefined,
    agentArgs: flags || null,
    promptDelivery: 'submit-after-ready',
    activate: false
  })
  const tabId = result?.surface.kind === 'local-terminal' ? result.surface.tabId : null
  if (tabId) {
    // A workspace not opened since the app started has no terminals running yet.
    requestBackgroundTerminalWorktreeMount({ worktreeId: args.worktreeId, tabIds: [tabId] })
    useAppStore.getState().setTabCustomTitle(tabId, args.name)
  }
  return tabId
}
