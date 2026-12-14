import { useState } from 'react'
import { readPersistedJson, writePersistedJsonSoon } from './dudu-ade-persistence'

/** useState that remembers the last value across restarts; a stored value of another type falls back. */
export function useSavedState<T>(key: string, initial: T): [T, (next: T) => void] {
  const [value, setValue] = useState<T>(() =>
    readPersistedJson<T>(
      `dudu-ade:saved:${key}`,
      initial,
      (raw) => typeof raw === typeof initial && raw !== null
    )
  )
  const set = (next: T): void => {
    setValue(next)
    writePersistedJsonSoon(`dudu-ade:saved:${key}`, next)
  }
  return [value, set]
}
