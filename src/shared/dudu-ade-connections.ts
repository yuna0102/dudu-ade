/** Accounts, outside services and paired Macs, as the 연결 screen shows them. Never carries tokens or settings values. */
export type AiAccount = {
  id: 'claude' | 'antigravity' | 'codex' | 'github'
  installed: boolean
  signedIn: boolean
  /** The signed-in account's own name or address, for telling two accounts apart. */
  who: string | null
}

export type ConnectionAgent = 'claude' | 'antigravity'
/** `login`: it is set up but its account must be allowed again. `failed`: it is set up but does not answer. */
export type ConnectionState = 'on' | 'login' | 'failed' | 'none'

export type ServiceConnection = {
  /** A known service's id, or the server's own name. */
  id: string
  name: string
  /** Name the agent's own command knows it by; null while it is not set up there. */
  agents: Partial<Record<ConnectionAgent, { state: ConnectionState; server: string | null }>>
}

/** A connection only one folder has: the reason one window has a service and another does not. */
export type FolderConnection = { server: string; folder: string }

export type ConnectionsStatus = {
  services: ServiceConnection[]
  folderOnly: FolderConnection[]
  /** Agents whose list could not be read, so their column is unknown rather than empty. */
  unread: ConnectionAgent[]
}

export type MacSetupStatus = {
  name: string
  laptop: boolean
  /** The Mac does not fall asleep by itself while on power. */
  staysAwake: boolean
  tailscale: 'missing' | 'off' | 'on'
  macs: { name: string; online: boolean }[]
}
