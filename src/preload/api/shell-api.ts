import type {
  BrainFilingResult,
  BrainTopic,
  BrainTopicFile,
  BrainTopicsResult
} from '../../shared/dudu-ade-brain-topics'
import type {
  AiAccount,
  ConnectionsStatus,
  MacSetupStatus
} from '../../shared/dudu-ade-connections'
import type {
  BrainAnswer,
  BrainQuestion,
  HandoffDoc,
  TaskPlan,
  TaskPlanRequest,
  VoiceMeaning
} from '../../shared/dudu-ade-task-plan'
import type { SharedInstructionStatus } from '../../shared/dudu-ade-shared-instructions'
import type { SkillSummary } from '../../shared/dudu-ade-skills'
import type {
  AgentActivity,
  AgentToolUse,
  CodeFileRead,
  GitBranchInfo,
  GitGraph
} from '../../shared/dudu-ade-code-board'
import type { RepoIconPickResult } from '../../shared/repo-icon-pick-failure-copy'
import type { ExecutionHostId } from '../../shared/execution-host'
import type { ShellPathExistence } from '../../shared/path-existence-batch'
import type {
  BoardMarkdownRead,
  BoardMarkdownWrite,
  AgentInstructionFile,
  AgentModelOption,
  AgentToolStatus,
  RecentMarkdown,
  TerminalAgentModel,
  TerminalHandoff,
  TranscriptAssetRequest,
  TranscriptAssets
} from '../../shared/dudu-ade-terminal-models'
import type {
  ShellOpenExternalEditorRequest,
  ShellOpenExternalEditorResult,
  ShellOpenLocalPathResult
} from '../../shared/shell-open-types'

export type {
  ShellOpenExternalEditorRequest,
  ShellOpenExternalEditorResult,
  ShellOpenLocalPathResult
} from '../../shared/shell-open-types'

export type ShellApi = {
  /** Every OS open names the path's owner; main refuses anything not owned by this computer. */
  openPath: (path: string, ownerHostId: ExecutionHostId) => Promise<void>
  openInFileManager: (
    path: string,
    ownerHostId: ExecutionHostId
  ) => Promise<ShellOpenLocalPathResult>
  openInExternalEditor: (
    request: ShellOpenExternalEditorRequest
  ) => Promise<ShellOpenExternalEditorResult>
  openUrl: (url: string) => Promise<void>
  openFilePath: (path: string, ownerHostId: ExecutionHostId) => Promise<boolean>
  openFileUri: (uri: string, ownerHostId: ExecutionHostId) => Promise<void>
  pathsExist?: (paths: string[]) => Promise<ShellPathExistence[]>
  /** `wakeWslDistro`: a click, a user act that may start a stopped WSL distro. */
  pathExists: (path: string, options?: { wakeWslDistro?: boolean }) => Promise<boolean>
  pickAttachment: () => Promise<string | null>
  pickAttachments: () => Promise<string[]>
  pickImage: () => Promise<string | null>
  pickRepoIconImage: () => Promise<RepoIconPickResult>
  pickAudio: () => Promise<string | null>
  pickDirectory: (args: { defaultPath?: string }) => Promise<string | null>
  copyFile: (args: { srcPath: string; destPath: string }) => Promise<void>
  /** Dudu ADE desktop only: model per pane key (`tabId:leafId`) of running Claude Code sessions. */
  duduAdeTerminalAgentModels?: () => Promise<Record<string, TerminalAgentModel>>
  /** Dudu ADE desktop only: recent terminal-to-terminal sends for board arrows. */
  duduAdeTerminalHandoffs?: () => Promise<TerminalHandoff[]>
  /** Dudu ADE desktop only: a send that does not pass through terminal.send (a board message to a chat). */
  duduAdeRecordHandoff?: (from: string, to: string) => Promise<void>
  /** Dudu ADE desktop only: files and artifact links from the panes' conversation logs. */
  duduAdeTranscriptAssets?: (request: TranscriptAssetRequest) => Promise<TranscriptAssets>
  /** Dudu ADE desktop only: board artifact and Markdown cards; main decides which paths they may touch. */
  duduAdeArtifactPageUrl?: (
    path: string,
    formAllow?: { hash: string; ports: number[] }
  ) => Promise<string | null>
  /** A page's content hash and the local ports its forms post to, and whether the user's allowance still holds for it. */
  /** A preview's form post came back: saved (saved=1 from its allowed port) or failed. Returns the way to stop listening. */
  onDuduAdeFormSaved?: (
    listener: (event: { page: string; verdict: 'saved' | 'failed' }) => void
  ) => () => void
  duduAdeArtifactFormInfo?: (
    path: string,
    formAllow?: { hash: string; ports: number[] }
  ) => Promise<{ hash: string; ports: number[]; allowed: boolean } | null>
  duduAdeReadOutIndex?: () => Promise<{ outRoot: string; text: string }>
  /** A published page with the same name and content as this local copy; only a suggestion for the user to confirm. */
  duduAdeArtifactTwin?: (path: string) => Promise<{ artifactUrl: string; name: string } | null>
  /** Dudu ADE desktop only: the one-time board restore file's text; main reads one fixed path. */
  /** Boards to make ready once, asked for in a file beside the app's data. */
  duduAdeReadBoardSetup?: () => Promise<string | null>
  duduAdeReadBoardRestore?: () => Promise<string | null>
  duduAdeReadBoardLayout?: () => Promise<string | null>
  /** Saves the board layout text; main picks the file and keeps ten dated backups. */
  duduAdeWriteBoardLayout?: (text: string) => Promise<boolean>
  /** Dudu ADE desktop only: conversation id to role name, from the desk's own file. */
  duduAdeDeskSessionNames?: () => Promise<Record<string, string>>
  duduAdePickMarkdown?: () => Promise<string | null>
  duduAdeRecentMarkdown?: () => Promise<RecentMarkdown[]>
  duduAdeAdoptMarkdown?: (path: string) => Promise<boolean>
  duduAdeCreateMarkdown?: (name: string) => Promise<string | null>
  duduAdeReadMarkdown?: (path: string) => Promise<BoardMarkdownRead>
  duduAdeWriteMarkdown?: (args: {
    path: string
    content: string
    expectedMtime: number
  }) => Promise<BoardMarkdownWrite>
  duduAdeAgentInstructions?: () => Promise<AgentInstructionFile[]>
  duduAdeAgentSkills?: () => Promise<AgentInstructionFile[]>
  duduAdeAgentTools?: () => Promise<AgentToolStatus[]>
  /** Available Antigravity (`agy`) models discovered from the CLI, or tier aliases as fallback. */
  duduAdeAntigravityModels?: () => Promise<AgentModelOption[]>
  duduAdeReadInstruction?: (path: string) => Promise<BoardMarkdownRead>
  duduAdeWriteInstruction?: (args: {
    path: string
    content: string
    expectedMtime: number | null
  }) => Promise<BoardMarkdownWrite>
  duduAdeArtifactThumb?: (id: string) => Promise<string | null>
  duduAdeCaptureArtifactThumb?: (contentsId: number, id: string) => Promise<string | null>
  /** This Mac's name, sleep setting, Tailscale and the other Macs on it. */
  duduAdeMacSetup?: () => Promise<MacSetupStatus>
  duduAdeOpenSleepSettings?: (laptop: boolean) => Promise<void>
  duduAdeAiAccounts?: () => Promise<AiAccount[]>
  /** Outside services per agent. Takes seconds: every service is asked whether it answers. */
  duduAdeConnections?: () => Promise<ConnectionsStatus>
  duduAdeConnectAntigravity?: (service: string) => Promise<boolean>
  /** Gives every folder a connection only one folder had. */
  duduAdeWidenConnection?: (args: { server: string; folder: string }) => Promise<boolean>
  duduAdeHandoffDocs?: () => Promise<HandoffDoc[]>
  /** Where and with whom a task should run; null when no plan could be made. */
  duduAdePlanTask?: (request: TaskPlanRequest) => Promise<TaskPlan | null>
  /** What a request in any language means; null when it could not be read. */
  duduAdeUnderstandVoice?: (args: {
    said: string
    windows: { key: string; name: string }[]
  }) => Promise<VoiceMeaning | null>
  duduAdeCreateTaskFolder?: (name: string) => Promise<string | null>
  duduAdeAskBrain?: (question: BrainQuestion) => Promise<BrainAnswer>
  /** Subjects the files are about, read from their titles; `keep` are the names in use. */
  duduAdeBrainTopics?: (args: {
    files: BrainTopicFile[]
    keep: string[]
  }) => Promise<BrainTopicsResult>
  /** Files up to FILING_BATCH documents under those subjects by what they say. */
  duduAdeBrainFile?: (args: {
    files: BrainTopicFile[]
    topics: BrainTopic[]
  }) => Promise<BrainFilingResult>
  duduAdeDesignBoard?: (description: string) => Promise<{ plan?: unknown; error?: string }>
  /** Korean one-line summary and category per installed skill (cached; the model is asked only for new ones). */
  duduAdeSkillSummaries?: () => Promise<Record<string, SkillSummary>>
  /** Files each Claude window and its sub-agents changed in the last half hour, by repository and branch. */
  duduAdeAgentActivity?: () => Promise<AgentActivity[]>
  /** Recent commits across branches (100) and PRs, for the git flow card. */
  duduAdeGitGraph?: (repo: string) => Promise<GitGraph>
  duduAdePickCodeFile?: () => Promise<string | null>
  /** Read-only text of a code file inside an open project, the results folder, or one the user picked. */
  duduAdeReadCodeFile?: (path: string) => Promise<CodeFileRead>
  duduAdeAgentToolUses?: () => Promise<AgentToolUse[]>
  duduAdeGitBranches?: (repo: string) => Promise<GitBranchInfo[]>
  duduAdeExcludeRelayDir?: (repo: string) => Promise<boolean>
  duduAdeSharedInstructions?: (repo: string) => Promise<SharedInstructionStatus | null>
  duduAdeLinkSharedInstructions?: (repo: string) => Promise<SharedInstructionStatus | null>
  duduAdeReadShared?: (repo: string, name: string) => Promise<BoardMarkdownRead>
  duduAdeWriteShared?: (args: {
    repo: string
    name: string
    content: string
    expectedMtime: number | null
  }) => Promise<BoardMarkdownWrite>
  duduAdeUnlinkShared?: (repo: string, name: string) => Promise<SharedInstructionStatus | null>
}
