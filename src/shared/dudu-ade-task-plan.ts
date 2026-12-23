/** Where a task given with Cmd+N should run. */
export type TaskPlace = 'window' | 'new' | 'folder'

export type TaskRole = { role: string; member: string; task: string; why: string }

export type TaskPlan = {
  place: TaskPlace
  /** Key of the open window that should take it. */
  windowKey: string | null
  /** Why this place, in one sentence. */
  reason: string
  folderName: string
  team: TaskRole[]
  /** Path of an earlier handoff document worth reading first. */
  handoff: string | null
}

export type PlanWindow = { key: string; name: string; folder: string; doing: string }
export type HandoffDoc = { path: string; name: string; mtime: number }

export type TaskPlanRequest = {
  task: string
  windows: PlanWindow[]
  members: { id: string; good: string }[]
  handoffs: HandoffDoc[]
}

/** A request in other words or another language, put as one the Voice screen can carry out. */
export type VoiceMeaning = {
  type: 'status' | 'decisions' | 'open' | 'send' | 'task' | 'unknown'
  windowKey: string | null
  /** The request in Korean. */
  text: string
}

export type BrainQuestion = {
  question: string
  files: { id: string; name: string; path: string }[]
}
export type BrainAnswer = { answer: string; used: string[] } | { error: string }
