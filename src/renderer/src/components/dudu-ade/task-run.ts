import type { PlanWindow, TaskPlan } from '../../../../shared/dudu-ade-task-plan'
import { uniqueWindowName } from './board-create'
import { newBoardId } from './board-layout-state'
import { sendToCard } from './board-link-send'
import type { BoardTerminal } from './board-terminal-listing'
import type { CommandFile } from './command-bar-store'
import { useDuduAdeStore } from './dudu-ade-store'
import { focusWhenListed } from './focus-when-listed'
import { launchAgentWindow } from './launch-agent-window'
import {
  goalPrompt,
  memberLabel,
  memberOf,
  processPrompt,
  validRelay,
  type BoardRelay
} from './relay'
import { windowBeside } from './task-plan'
import type { WorktreeChoice } from './worktree-choices'

export type TaskRun = {
  task: string
  plan: TaskPlan
  files: readonly CommandFile[]
  /** The open window that takes it, when the plan says so. */
  terminal: BoardTerminal | undefined
  workspace: WorktreeChoice | undefined
  /** The open terminals; a new one is placed beside the most alike. */
  neighbors: readonly PlanWindow[]
}

export type TaskRunResult = { ok: true; said: string } | { ok: false; error: string }

const shortId = (): string =>
  newBoardId()
    .replace(/[^A-Za-z0-9]/g, '')
    .slice(0, 8)

/** What a window is told: the work, what to read first, and where the results go. */
export function taskPrompt(
  task: string,
  part: string | null,
  read: readonly CommandFile[],
  handoff: string | null,
  folder: string | null
): string {
  const files = [...(handoff ? [`인계 문서 ${handoff}`] : []), ...read.map((f) => f.path)]
  return [
    task,
    part && part !== task ? `맡은 부분: ${part}` : '',
    files.length > 0 ? `먼저 읽을 자료: ${files.join(', ')}` : '',
    folder ? `결과물은 이 폴더에 저장해 주세요: ${folder}` : ''
  ]
    .filter(Boolean)
    .join('\n')
}

/** A conductor and one node per role; the conductor hands the parts out and each opens its own window. */
export function relayFor(run: TaskRun, workspace: WorktreeChoice): BoardRelay {
  const head = { id: `n${shortId()}`, role: '지휘', member: 'opus', conductor: true }
  const nodes = run.plan.team.map((entry) => ({
    id: `n${shortId()}`,
    role: entry.role,
    scope: entry.task,
    member: entry.member
  }))
  const relay: BoardRelay = {
    id: shortId(),
    goal: run.task,
    worktreeId: workspace.id,
    worktreePath: workspace.path,
    where: `${workspace.repo}, ${workspace.branch}`,
    nodes: [head, ...nodes],
    edges: nodes.map((node): [string, string] => [head.id, node.id]),
    confirmEach: false,
    planMtime: 0,
    batch: 0
  }
  return {
    ...relay,
    told: processPrompt(relay, (node) => `터미널 없음(새로 열면 ${memberLabel(node.member)})`, [])
  }
}

/** Carries the plan out: into an open window, a new one, or a team led by a conductor. */
export async function runTask(run: TaskRun): Promise<TaskRunResult> {
  const { plan, task, files, terminal, workspace } = run
  const store = useDuduAdeStore.getState()
  if (plan.place === 'window') {
    if (!terminal) {
      return { ok: false, error: '고른 터미널이 닫혔습니다. 다른 터미널을 골라 주세요' }
    }
    const sent = await sendToCard(
      terminal,
      taskPrompt(task, null, files, plan.handoff, null)
    ).catch(() => false)
    if (!sent) {
      return { ok: false, error: '터미널에 보내지 못했습니다. 창이 열려 있는지 확인해 주세요' }
    }
    store.openPanel('board')
    store.focusCard(terminal.key)
    return { ok: true, said: '터미널에 전했습니다' }
  }
  if (!workspace) {
    return { ok: false, error: '작업 공간이 없습니다. 프로젝트 폴더를 먼저 추가해 주세요' }
  }
  const folder =
    plan.place === 'folder'
      ? await window.api.shell.duduAdeCreateTaskFolder?.(plan.folderName).catch(() => null)
      : null
  if (plan.place === 'folder' && !folder) {
    return { ok: false, error: '폴더를 만들지 못했습니다. 폴더 이름을 바꿔 주세요' }
  }
  // New windows open on this Mac, so its board is the one that shows them.
  store.setBoardHost(null)
  const team = plan.team.length > 1
  const relay = team ? relayFor(run, workspace) : null
  const first = plan.team[0]
  const member = memberOf(team ? 'opus' : (first?.member ?? 'sonnet'))
  const taken = new Set(Object.values(useDuduAdeStore.getState().board.names ?? {}))
  const name = uniqueWindowName(plan.folderName, taken)
  const prompt = taskPrompt(task, null, files, plan.handoff, folder ?? null)
  const tabId = launchAgentWindow({
    agent: member.agent,
    model: member.model,
    worktreeId: workspace.id,
    name,
    prompt: relay ? `${relay.told}\n\n${goalPrompt(prompt)}` : prompt
  })
  if (!tabId) {
    return { ok: false, error: '새 터미널을 열지 못했습니다. 작업 공간을 확인해 주세요' }
  }
  if (relay) {
    // A board holds one relay; one already running keeps its board.
    if (validRelay(useDuduAdeStore.getState().board.relay)) {
      useDuduAdeStore.getState().addBoard(plan.folderName)
    }
    const nodes = relay.nodes.map((node) =>
      node.conductor ? { ...node, pendingTab: tabId } : node
    )
    useDuduAdeStore.getState().updateBoard(() => ({ relay: { ...relay, nodes } }))
    void window.api.shell.duduAdeExcludeRelayDir?.(workspace.path)
  }
  useDuduAdeStore.getState().openPanel('board')
  const about = [task, plan.folderName, ...plan.team.map((entry) => entry.task)].join(' ')
  void focusWhenListed(
    (t) => t.tabId === tabId,
    plan.windowKey ?? windowBeside(about, run.neighbors, workspace.id)
  )
  return {
    ok: true,
    said: relay
      ? `지휘 터미널을 열었습니다. ${plan.team.map((entry) => entry.role).join(', ')} 담당은 차례가 되면 열립니다`
      : `"${name}" 터미널을 열고 시작했습니다`
  }
}
