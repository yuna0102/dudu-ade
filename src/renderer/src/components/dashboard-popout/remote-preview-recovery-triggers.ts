/** Calls back when a dead link may work again: the network returned, the Mac woke, or the host's control link came up. */
export function onRemotePreviewRecoveryTrigger(
  environmentId: string,
  callback: () => void
): () => void {
  window.addEventListener('online', callback)
  const offResumed = window.api?.ui?.onSystemResumed?.(callback)
  let ready: boolean | null = null
  const offDiagnostics = window.api?.runtimeEnvironments?.onSharedControlDiagnostics?.((event) => {
    if (event.environmentId !== environmentId) {
      return
    }
    const nowReady = event.diagnostics.state === 'ready'
    if (nowReady && ready !== true) {
      callback()
    }
    ready = nowReady
  })
  return () => {
    window.removeEventListener('online', callback)
    offResumed?.()
    offDiagnostics?.()
  }
}
