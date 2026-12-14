import { useEffect, useState } from 'react'
import { chatImageAccess } from '@/lib/local-file-access'

export const IMAGE_FILE = /\.(png|jpe?g|gif|webp|svg|avif)$/i

/** The local path of a dropped image file, or null for anything else. */
export function droppedImagePaths(files: FileList | readonly File[]): string[] {
  return [...files]
    .map((file) => window.api.fs.getPathForFile?.(file) ?? '')
    .filter((path) => IMAGE_FILE.test(path))
}

/** Card: one local image (a mockup or screenshot), read through the same reader as asset previews. Drop another to swap. */
export function ImageBody({
  filePath,
  onFile
}: {
  filePath: string
  onFile: (filePath: string) => void
}): React.JSX.Element {
  const [src, setSrc] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let cancelled = false
    setSrc(null)
    setFailed(false)
    if (!filePath) {
      return
    }
    window.api.fs
      .readFile({ filePath, access: chatImageAccess(), rangePreview: true })
      .then((result) => {
        if (cancelled) {
          return
        }
        const url =
          result.mediaUrl ??
          (result.isBinary && result.mimeType
            ? `data:${result.mimeType};base64,${result.content}`
            : null)
        setSrc(url)
        setFailed(!url)
      })
      .catch(() => !cancelled && setFailed(true))
    return () => {
      cancelled = true
    }
  }, [filePath])

  return (
    <div
      className="flex h-full min-h-0 flex-col"
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes('Files')) {
          event.preventDefault()
          event.stopPropagation()
        }
      }}
      onDrop={(event) => {
        const [path] = droppedImagePaths(event.dataTransfer.files)
        if (path) {
          event.preventDefault()
          event.stopPropagation()
          onFile(path)
        }
      }}
    >
      {src ? (
        <img
          src={src}
          alt={filePath}
          className="min-h-0 flex-1 bg-white/5 object-contain"
          draggable={false}
        />
      ) : (
        <div className="flex flex-1 items-center justify-center px-4 text-center text-xs text-muted-foreground">
          {failed
            ? '이미지를 열지 못했습니다. 파일을 다시 끌어다 놓아 주세요.'
            : filePath
              ? '불러오는 중입니다'
              : '이미지 파일(png, jpg, gif, webp, svg)을 여기에 끌어다 놓아 주세요'}
        </div>
      )}
      {filePath && (
        <div className="truncate border-t border-border px-2 py-0.5 font-mono text-2xs text-muted-foreground">
          {filePath}
        </div>
      )}
    </div>
  )
}
