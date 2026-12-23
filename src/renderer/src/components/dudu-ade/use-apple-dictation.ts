import { useEffect } from 'react'
import { useAppStore } from '@/store'

const MOVED = 'dudu-ade:apple-dictation:v1'
const MODEL = 'apple-speech'

/** Once per Mac: dictation moves to the engine built into macOS, the one that understands Korean best here. */
export function useAppleDictation(): void {
  const settings = useAppStore((s) => s.settings)
  const updateSettings = useAppStore((s) => s.updateSettings)
  const loaded = settings !== null
  useEffect(() => {
    if (!loaded || localStorage.getItem(MOVED)) {
      return
    }
    void window.api.speech
      .getCatalog()
      .then((catalog) => {
        const voice = useAppStore.getState().settings?.voice
        if (!voice || !catalog.some((model) => model.id === MODEL)) {
          return
        }
        localStorage.setItem(MOVED, '1')
        return updateSettings({ voice: { ...voice, enabled: true, sttModel: MODEL } })
      })
      .catch(() => undefined)
  }, [loaded, updateSettings])
}
