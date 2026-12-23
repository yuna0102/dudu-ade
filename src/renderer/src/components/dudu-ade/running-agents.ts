type Foreground = { agent?: string | null; shellForeground?: boolean } | null | undefined

/** Pane keys with an AI in them: its process was found, or the runtime sees it in front of the shell. */
export function runningAgents(
  processes: Readonly<Record<string, { agent?: string }>>,
  foreground: Readonly<Record<string, Foreground>>
): ReadonlySet<string> {
  const back = (key: string): boolean => foreground[key]?.shellForeground === true
  return new Set([
    ...Object.keys(processes).filter((key) => processes[key]?.agent && !back(key)),
    ...Object.keys(foreground).filter((key) => foreground[key]?.agent && !back(key))
  ])
}
