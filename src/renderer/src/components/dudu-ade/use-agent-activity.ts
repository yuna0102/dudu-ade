import { useEffect } from 'react'
import { useDuduAdeStore } from './dudu-ade-store'

const ACTIVITY_POLL_MS = 8_000

/** Keeps the store's agent activity fresh while the board is shown; a hidden window does not poll. */
export function useAgentActivityPoll(): void {
  useEffect(() => {
    const read = window.api.shell.duduAdeAgentActivity
    if (!read) {
      return
    }
    let last = ''
    const poll = (): void => {
      if (document.visibilityState === 'hidden') {
        return
      }
      void read()
        .then((activity) => {
          const encoded = JSON.stringify(activity)
          if (encoded !== last) {
            last = encoded
            useDuduAdeStore.getState().setAgentActivity(activity)
          }
        })
        .catch(() => undefined)
    }
    poll()
    const interval = setInterval(poll, ACTIVITY_POLL_MS)
    return () => clearInterval(interval)
  }, [])
}
