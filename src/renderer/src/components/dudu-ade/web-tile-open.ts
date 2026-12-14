import { useAppStore } from '@/store'
import { useDuduAdeStore } from './dudu-ade-store'

/**
 * Sites that refuse to load inside a frame or need a sign-in the frame cannot finish (Google sign-in will not run in
 * a frame at all). These open in the app's own browser tab, which keeps sign-ins, instead of failing in the card.
 */
const SIGN_IN_HOSTS =
  /(^|\.)(google\.com|googleusercontent\.com|notion\.so|notion\.site|github\.com|linear\.app|slack\.com|atlassian\.net|microsoft\.com|live\.com|office\.com|sharepoint\.com|dropbox\.com)$/

export function needsAppBrowser(url: string): boolean {
  try {
    return SIGN_IN_HOSTS.test(new URL(url).hostname)
  } catch {
    return false
  }
}

/** Opens the page in a browser tab of the workspace in front and closes the board so it shows. */
export function openInAppBrowser(url: string): boolean {
  const app = useAppStore.getState()
  const worktreeId = app.activeWorktreeId
  if (!worktreeId) {
    return false
  }
  app.createBrowserTab(worktreeId, url, { activate: true })
  useDuduAdeStore.getState().closePanel()
  return true
}

export const openInChrome = (url: string): void => void window.api.shell.openUrl(url)
