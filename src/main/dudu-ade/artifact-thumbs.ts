import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { app, ipcMain, webContents } from 'electron'

const THUMB_WIDTH = 640
const thumbDir = (): string => join(app.getPath('userData'), 'dudu-ade-artifact-thumbs')

/** claude.ai artifact ids are short url-safe tokens; anything else never becomes a file name. */
/** Text of claude.ai's not-found or no-access page, in Korean or English. */
export function isErrorPageText(text: string): boolean {
  return /페이지를 찾을 수 없|찾을 수 없습니다|page (could )?not (be )?found|404 not found|^\s*404\b|don't have access|접근 권한/i.test(
    text
  )
}

export const isThumbId = (id: unknown): id is string =>
  typeof id === 'string' && /^[A-Za-z0-9_-]{6,80}$/.test(id)

/** Gallery tiles show a saved screenshot instead of keeping one live page per tile. */
export function registerArtifactThumbHandlers(): void {
  ipcMain.handle('duduAde:artifactThumb', async (_event, id: unknown): Promise<string | null> => {
    if (!isThumbId(id)) {
      return null
    }
    const bytes = await readFile(join(thumbDir(), `${id}.jpg`)).catch(() => null)
    return bytes ? `data:image/jpeg;base64,${bytes.toString('base64')}` : null
  })

  ipcMain.handle(
    'duduAde:captureArtifactThumb',
    async (_event, contentsId: unknown, id: unknown): Promise<string | null> => {
      if (typeof contentsId !== 'number' || !isThumbId(id)) {
        return null
      }
      const guest = webContents.fromId(contentsId)
      // Only a claude.ai guest page is captured, never the app window or another site.
      if (
        !guest ||
        guest.getType() !== 'webview' ||
        !guest.getURL().startsWith('https://claude.ai/')
      ) {
        return null
      }
      // An error page ("page not found") is not kept as the artifact's picture.
      const text = await guest
        .executeJavaScript('(document.body?.innerText || "").slice(0, 400)')
        .catch(() => '')
      if (isErrorPageText(String(text))) {
        return null
      }
      const image = await guest.capturePage()
      if (image.isEmpty()) {
        return null
      }
      const jpeg = image.resize({ width: THUMB_WIDTH }).toJPEG(75)
      await mkdir(thumbDir(), { recursive: true })
      await writeFile(join(thumbDir(), `${id}.jpg`), jpeg)
      return `data:image/jpeg;base64,${jpeg.toString('base64')}`
    }
  )
}
