import { newAgentLaunchRequestId } from '@/lib/agent-launch-request-id'
import { launchAgentInNewTab } from '@/lib/launch-agent-in-new-tab'
import { useAppStore } from '@/store'
import type { SlotAgent } from './board-templates'

const shellQuote = (value: string): string => `'${value.replace(/'/g, `'\\''`)}'`

/** Opens an agent in a new terminal tab named after its role; the prompt is typed once the agent is ready. */
export function launchAgentWindow(args: {
  agent: SlotAgent
  model: string
  worktreeId: string
  name: string
  prompt: string
}): string | null {
  const flags =
    args.agent === 'claude'
      ? [`-n ${shellQuote(args.name)}`, args.model ? `--model ${shellQuote(args.model)}` : '']
          .join(' ')
          .trim()
      : ''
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
    useAppStore.getState().setTabCustomTitle(tabId, args.name)
  }
  return tabId
}
