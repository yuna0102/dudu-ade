/** Which agent instruction files a repository has, and whether each agent's own file pulls in the shared AGENTS.md. */
export type SharedInstructionStatus = {
  agents: boolean
  claude: { exists: boolean; imports: boolean }
  gemini: { exists: boolean; imports: boolean }
}
