import { useState } from 'react'
import type { CommandFile } from './command-bar-store'

const LINK = /^https?:\/\/\S+$/i

/** A file by its name, a link by its site. */
export function attachmentOf(path: string): CommandFile {
  if (LINK.test(path)) {
    const { hostname, pathname } = new URL(path)
    const end = pathname.split('/').findLast(Boolean)
    return { path, name: `${hostname.replace(/^www\./, '')}${end ? `/${end}` : ''}`.slice(0, 40) }
  }
  return { path, name: path.split('/').pop() || path }
}

/** Links in dropped or pasted text, when there is nothing else in it. */
export function linksIn(text: string): string[] {
  const parts = text.split(/\s+/).filter((part) => part && !part.startsWith('#'))
  return parts.length > 0 && parts.every((part) => LINK.test(part) && URL.canParse(part))
    ? parts
    : []
}

export type Attachments = {
  files: CommandFile[]
  add: (paths: readonly string[]) => void
  remove: (path: string) => void
  clear: () => void
}

/** Files and links that go along with a request. */
export function useAttachments(start: readonly CommandFile[] = []): Attachments {
  const [files, setFiles] = useState<CommandFile[]>([...start])
  return {
    files,
    add: (paths) =>
      setFiles((before) => [
        ...before,
        ...[...new Set(paths)]
          .filter((path) => !before.some((file) => file.path === path))
          .map(attachmentOf)
      ]),
    remove: (path) => setFiles((before) => before.filter((file) => file.path !== path)),
    clear: () => setFiles([])
  }
}
