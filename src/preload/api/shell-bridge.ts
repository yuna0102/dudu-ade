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
import { ipcRenderer } from 'electron'
import type {
  ShellOpenExternalEditorRequest,
  ShellOpenExternalEditorResult,
  ShellOpenLocalPathResult
} from '../../shared/shell-open-types'
import type { ExecutionHostId } from '../../shared/execution-host'
import type { ShellPathExistence } from '../../shared/path-existence-batch'
import type { PreloadApi } from '../api-types'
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

export const shellApi = {
  openPath: (path: string, ownerHostId: ExecutionHostId): Promise<void> =>
    ipcRenderer.invoke('shell:openPath', path, ownerHostId),

  openInFileManager: (
    path: string,
    ownerHostId: ExecutionHostId
  ): Promise<ShellOpenLocalPathResult> =>
    ipcRenderer.invoke('shell:openInFileManager', path, ownerHostId),

  openInExternalEditor: (
    request: ShellOpenExternalEditorRequest
  ): Promise<ShellOpenExternalEditorResult> =>
    ipcRenderer.invoke('shell:openInExternalEditor', request),

  openUrl: (url: string): Promise<void> => ipcRenderer.invoke('shell:openUrl', url),

  openFilePath: (path: string, ownerHostId: ExecutionHostId): Promise<boolean> =>
    ipcRenderer.invoke('shell:openFilePath', path, ownerHostId),

  openFileUri: (uri: string, ownerHostId: ExecutionHostId): Promise<void> =>
    ipcRenderer.invoke('shell:openFileUri', uri, ownerHostId),

  pathsExist: (paths: string[]): Promise<ShellPathExistence[]> =>
    ipcRenderer.invoke('shell:pathsExist', paths),
  pathExists: (path: string, options?: { wakeWslDistro?: boolean }): Promise<boolean> =>
    ipcRenderer.invoke('shell:pathExists', path, options),

  pickAttachment: (): Promise<string | null> => ipcRenderer.invoke('shell:pickAttachment'),

  pickAttachments: (): Promise<string[]> => ipcRenderer.invoke('shell:pickAttachments'),

  pickImage: (): Promise<string | null> => ipcRenderer.invoke('shell:pickImage'),

  pickRepoIconImage: (): Promise<RepoIconPickResult> =>
    ipcRenderer.invoke('shell:pickRepoIconImage'),

  pickAudio: (): Promise<string | null> => ipcRenderer.invoke('shell:pickAudio'),

  pickDirectory: (args: { defaultPath?: string }): Promise<string | null> =>
    ipcRenderer.invoke('shell:pickDirectory', args),

  copyFile: (args: { srcPath: string; destPath: string }): Promise<void> =>
    ipcRenderer.invoke('shell:copyFile', args),

  duduAdeTerminalAgentModels: (): Promise<Record<string, TerminalAgentModel>> =>
    ipcRenderer.invoke('duduAde:terminalAgentModels'),

  duduAdeTerminalHandoffs: (): Promise<TerminalHandoff[]> =>
    ipcRenderer.invoke('duduAde:terminalHandoffs'),

  duduAdeRecordHandoff: (from: string, to: string): Promise<void> =>
    ipcRenderer.invoke('duduAde:recordHandoff', from, to),

  duduAdeTranscriptAssets: (request: TranscriptAssetRequest): Promise<TranscriptAssets> =>
    ipcRenderer.invoke('duduAde:transcriptAssets', request),

  duduAdeArtifactPageUrl: (
    path: string,
    formAllow?: { hash: string; ports: number[] }
  ): Promise<string | null> => ipcRenderer.invoke('duduAde:artifactPageUrl', path, formAllow),

  onDuduAdeFormSaved: (
    listener: (event: { page: string; verdict: 'saved' | 'failed' }) => void
  ): (() => void) => {
    const handler = (
      _event: unknown,
      payload: { page: string; verdict: 'saved' | 'failed' }
    ): void => listener(payload)
    ipcRenderer.on('duduAde:formSaved', handler)
    return () => ipcRenderer.removeListener('duduAde:formSaved', handler)
  },

  duduAdeArtifactFormInfo: (
    path: string,
    formAllow?: { hash: string; ports: number[] }
  ): Promise<{ hash: string; ports: number[]; allowed: boolean } | null> =>
    ipcRenderer.invoke('duduAde:artifactFormInfo', path, formAllow),

  duduAdeArtifactTwin: (path: string): Promise<{ artifactUrl: string; name: string } | null> =>
    ipcRenderer.invoke('duduAde:artifactTwin', path),

  duduAdeReadOutIndex: (): Promise<{ outRoot: string; text: string }> =>
    ipcRenderer.invoke('duduAde:readOutIndex'),

  duduAdeReadBoardSetup: (): Promise<string | null> => ipcRenderer.invoke('duduAde:readBoardSetup'),

  duduAdeReadBoardRestore: (): Promise<string | null> =>
    ipcRenderer.invoke('duduAde:readBoardRestore'),

  duduAdeReadBoardLayout: (): Promise<string | null> =>
    ipcRenderer.invoke('duduAde:readBoardLayout'),

  duduAdeWriteBoardLayout: (text: string): Promise<boolean> =>
    ipcRenderer.invoke('duduAde:writeBoardLayout', text),

  duduAdeDeskSessionNames: (): Promise<Record<string, string>> =>
    ipcRenderer.invoke('duduAde:deskSessionNames'),

  duduAdePickMarkdown: (): Promise<string | null> => ipcRenderer.invoke('duduAde:pickMarkdown'),

  duduAdeRecentMarkdown: (): Promise<RecentMarkdown[]> =>
    ipcRenderer.invoke('duduAde:recentMarkdown'),

  duduAdeAdoptMarkdown: (path: string): Promise<boolean> =>
    ipcRenderer.invoke('duduAde:adoptMarkdown', path),

  duduAdeCreateMarkdown: (name: string): Promise<string | null> =>
    ipcRenderer.invoke('duduAde:createMarkdown', name),

  duduAdeReadMarkdown: (path: string): Promise<BoardMarkdownRead> =>
    ipcRenderer.invoke('duduAde:readMarkdown', path),

  duduAdeWriteMarkdown: (args: {
    path: string
    content: string
    expectedMtime: number
  }): Promise<BoardMarkdownWrite> => ipcRenderer.invoke('duduAde:writeMarkdown', args),

  duduAdeAgentInstructions: (): Promise<AgentInstructionFile[]> =>
    ipcRenderer.invoke('duduAde:agentInstructions'),

  duduAdeAgentSkills: (): Promise<AgentInstructionFile[]> =>
    ipcRenderer.invoke('duduAde:agentSkills'),

  duduAdeAgentTools: (): Promise<AgentToolStatus[]> => ipcRenderer.invoke('duduAde:agentTools'),

  duduAdeAntigravityModels: (): Promise<AgentModelOption[]> =>
    ipcRenderer.invoke('duduAde:antigravityModels'),

  duduAdeReadInstruction: (path: string): Promise<BoardMarkdownRead> =>
    ipcRenderer.invoke('duduAde:readInstruction', path),

  duduAdeWriteInstruction: (args: {
    path: string
    content: string
    expectedMtime: number | null
  }): Promise<BoardMarkdownWrite> => ipcRenderer.invoke('duduAde:writeInstruction', args),

  duduAdeArtifactThumb: (id: string): Promise<string | null> =>
    ipcRenderer.invoke('duduAde:artifactThumb', id),

  duduAdeCaptureArtifactThumb: (contentsId: number, id: string): Promise<string | null> =>
    ipcRenderer.invoke('duduAde:captureArtifactThumb', contentsId, id),

  duduAdeMacSetup: (): Promise<MacSetupStatus> => ipcRenderer.invoke('duduAde:macSetup'),

  duduAdeOpenSleepSettings: (laptop: boolean): Promise<void> =>
    ipcRenderer.invoke('duduAde:openSleepSettings', laptop),

  duduAdeAiAccounts: (): Promise<AiAccount[]> => ipcRenderer.invoke('duduAde:aiAccounts'),

  duduAdeConnections: (): Promise<ConnectionsStatus> => ipcRenderer.invoke('duduAde:connections'),

  duduAdeConnectAntigravity: (service: string): Promise<boolean> =>
    ipcRenderer.invoke('duduAde:connectAntigravity', service),

  duduAdeWidenConnection: (args: { server: string; folder: string }): Promise<boolean> =>
    ipcRenderer.invoke('duduAde:widenConnection', args),

  duduAdeHandoffDocs: (): Promise<HandoffDoc[]> => ipcRenderer.invoke('duduAde:handoffDocs'),

  duduAdePlanTask: (request: TaskPlanRequest): Promise<TaskPlan | null> =>
    ipcRenderer.invoke('duduAde:planTask', request),

  duduAdeUnderstandVoice: (args: {
    said: string
    windows: { key: string; name: string }[]
  }): Promise<VoiceMeaning | null> => ipcRenderer.invoke('duduAde:understandVoice', args),

  duduAdeCreateTaskFolder: (name: string): Promise<string | null> =>
    ipcRenderer.invoke('duduAde:createTaskFolder', name),

  duduAdeAskBrain: (question: BrainQuestion): Promise<BrainAnswer> =>
    ipcRenderer.invoke('duduAde:askBrain', question),

  duduAdeBrainTopics: (args: {
    files: BrainTopicFile[]
    keep: string[]
  }): Promise<BrainTopicsResult> => ipcRenderer.invoke('duduAde:brainTopics', args),

  duduAdeBrainFile: (args: {
    files: BrainTopicFile[]
    topics: BrainTopic[]
  }): Promise<BrainFilingResult> => ipcRenderer.invoke('duduAde:brainFile', args),

  duduAdeDesignBoard: (description: string): Promise<{ plan?: unknown; error?: string }> =>
    ipcRenderer.invoke('duduAde:designBoard', description),

  duduAdeSkillSummaries: (): Promise<Record<string, SkillSummary>> =>
    ipcRenderer.invoke('duduAde:skillSummaries'),

  duduAdeAgentActivity: (): Promise<AgentActivity[]> => ipcRenderer.invoke('duduAde:agentActivity'),

  duduAdeGitGraph: (repo: string): Promise<GitGraph> =>
    ipcRenderer.invoke('duduAde:gitGraph', repo),

  duduAdePickCodeFile: (): Promise<string | null> => ipcRenderer.invoke('duduAde:pickCodeFile'),

  duduAdeReadCodeFile: (path: string): Promise<CodeFileRead> =>
    ipcRenderer.invoke('duduAde:readCodeFile', path),

  duduAdeAgentToolUses: (): Promise<AgentToolUse[]> => ipcRenderer.invoke('duduAde:agentToolUses'),

  duduAdeGitBranches: (repo: string): Promise<GitBranchInfo[]> =>
    ipcRenderer.invoke('duduAde:gitBranches', repo),

  duduAdeExcludeRelayDir: (repo: string): Promise<boolean> =>
    ipcRenderer.invoke('duduAde:excludeRelayDir', repo),

  duduAdeSharedInstructions: (repo: string): Promise<SharedInstructionStatus | null> =>
    ipcRenderer.invoke('duduAde:sharedInstructions', repo),

  duduAdeLinkSharedInstructions: (repo: string): Promise<SharedInstructionStatus | null> =>
    ipcRenderer.invoke('duduAde:linkSharedInstructions', repo),

  duduAdeReadShared: (repo: string, name: string): Promise<BoardMarkdownRead> =>
    ipcRenderer.invoke('duduAde:readShared', repo, name),

  duduAdeWriteShared: (args: {
    repo: string
    name: string
    content: string
    expectedMtime: number | null
  }): Promise<BoardMarkdownWrite> => ipcRenderer.invoke('duduAde:writeShared', args),

  duduAdeUnlinkShared: (repo: string, name: string): Promise<SharedInstructionStatus | null> =>
    ipcRenderer.invoke('duduAde:unlinkShared', repo, name)
} satisfies PreloadApi['shell']
