/** One agent (a window, or a sub-agent inside it) and the files it changed in one branch, newest first. */
export type AgentActivity = {
  paneKey: string
  /** Null for the window's own agent; a sub-agent shows the task it was given. */
  subagent: { id: string; description: string } | null
  repo: string
  repoName: string
  branch: string
  files: { path: string; at: number }[]
  lastAt: number
}

export type GitGraphCommit = {
  hash: string
  parents: string[]
  refs: string[]
  subject: string
  author: string
  at: number
}

export type GitGraphPr = {
  number: number
  branch: string
  state: 'OPEN' | 'MERGED' | 'CLOSED'
  review: string | null
  checks: 'pass' | 'fail' | 'running' | null
}

export type GitGraph = { commits: GitGraphCommit[]; prs: GitGraphPr[] } | { error: string }

export type CodeFileRead =
  | { status: 'ok'; content: string; mtime: number }
  | { status: 'denied' | 'missing' | 'too-large' }

/** Files a code card shows as text. */
export const CODE_FILE_EXTENSIONS = [
  'sql',
  'ts',
  'tsx',
  'js',
  'jsx',
  'mjs',
  'cjs',
  'py',
  'sh',
  'zsh',
  'bash',
  'json',
  'yaml',
  'yml',
  'toml',
  'css',
  'scss',
  'html',
  'go',
  'rs',
  'java',
  'kt',
  'swift',
  'rb',
  'php',
  'c',
  'h',
  'cpp',
  'txt',
  'env.example',
  'graphql',
  'prisma',
  'md'
]

export type OutsideTool = 'github' | 'figma' | 'chrome' | 'linear'

/** An outside tool (GitHub via gh or git push, Figma, Chrome, Linear) or a skill a window used lately. */
export type AgentToolUse = {
  paneKey: string
  tool: OutsideTool | 'skill'
  at: number
  /** What it did, short: the gh command or the tool's action name. */
  detail: string
}

/** A local branch of a repository, newest commit first. */
export type GitBranchInfo = {
  name: string
  /** Checked out in the folder that was asked about. */
  current: boolean
  upstream: string | null
  ahead: number
  behind: number
  /** The upstream branch was deleted on the remote. */
  gone: boolean
  subject: string
  at: number
}
