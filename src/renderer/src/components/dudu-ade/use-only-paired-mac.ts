import { useEffect } from 'react'
import { useAppStore } from '@/store'
import { BOARD_HOST_STORAGE_KEY } from './board-host'
import { useDuduAdeStore } from './dudu-ade-store'

/** The Mac to open without asking: the only paired one, until the user picks a Mac themselves. */
export function onlyPairedMac(ids: readonly string[], picked: string | null): string | null {
  return picked === null && ids.length === 1 ? ids[0] : null
}

export function useOnlyPairedMac(): void {
  const ids = useAppStore((s) => s.runtimeEnvironments.map((entry) => entry.id).join('\n'))
  useEffect(() => {
    const only = onlyPairedMac(
      ids ? ids.split('\n') : [],
      window.localStorage.getItem(BOARD_HOST_STORAGE_KEY)
    )
    if (only) {
      useDuduAdeStore.getState().setBoardHost(only)
    }
  }, [ids])
}
