import { useEffect, useState } from 'react'

let known: string[] = []

/** The AI programs installed on this Mac. */
export function useAgentTools(): readonly string[] {
  const [tools, setTools] = useState(known)
  useEffect(() => {
    if (known.length > 0) {
      return
    }
    void window.api.shell
      .duduAdeAgentTools?.()
      .then((found) => {
        known = found.filter((tool) => tool.installed).map((tool) => tool.agent)
        setTools(known)
      })
      .catch(() => undefined)
  }, [])
  return tools
}
