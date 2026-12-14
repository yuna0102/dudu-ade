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

/** An outside tool a window used lately: GitHub (gh, git push), Figma, Chrome or Linear. */
export type AgentToolUse = {
  paneKey: string
  tool: 'github' | 'figma' | 'chrome' | 'linear'
  at: number
  /** What it did, short: the gh command or the tool's action name. */
  detail: string
}
