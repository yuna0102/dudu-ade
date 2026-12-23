import { execFile } from 'node:child_process'
import { open } from 'node:fs/promises'

const HEAD_BYTES = 24_000
const MAC_TIMEOUT_MS = 90_000
const PICTURE = /\.(png|jpe?g|webp|gif|avif)$/i
/** Reading words takes seconds a picture; a pile of them is judged by names and neighbours. */
const MAX_PICTURES = 8
const TEXT = /\.(md|mdx|html?|csv|txt)$/i
const WORDS = /\.(docx?|rtf|odt)$/i
/** Where the words are inside each kind of zipped document. */
const ZIPPED: Record<string, string> = {
  pptx: 'ppt/slides/slide*.xml',
  xlsx: 'xl/sharedStrings.xml',
  hwpx: 'Contents/section*.xml'
}

// PDFKit reads a PDF's text and Vision the words in a picture; both come with macOS, so nothing leaves this Mac here.
const MAC_SCRIPT = `ObjC.import('PDFKit'); ObjC.import('Vision')
function run(paths) {
  return JSON.stringify(paths.map((path) => {
    try {
      const url = $.NSURL.fileURLWithPath(path)
      if (/\\.pdf$/i.test(path)) return ObjC.unwrap($.PDFDocument.alloc.initWithURL(url).string).slice(0, 3000)
      const request = $.VNRecognizeTextRequest.alloc.init
      request.recognitionLanguages = $(['ko-KR', 'en-US'])
      $.VNImageRequestHandler.alloc.initWithURLOptions(url, $({})).performRequestsError($([request]), null)
      const words = []
      for (let i = 0; i < request.results.count && i < 40; i++)
        words.push(ObjC.unwrap(request.results.objectAtIndex(i).topCandidates(1).objectAtIndex(0).string))
      return words.join(' ')
    } catch (error) { return '' }
  }))
}`

const run = (command: string, args: string[], timeout: number): Promise<string> =>
  new Promise((resolve) => {
    execFile(command, args, { timeout, maxBuffer: 8 * 1024 * 1024 }, (_error, out) =>
      resolve(out ?? '')
    )
  })

async function head(path: string): Promise<string> {
  const handle = await open(path, 'r')
  try {
    const buffer = Buffer.alloc(HEAD_BYTES)
    const { bytesRead } = await handle.read(buffer, 0, HEAD_BYTES, 0)
    return buffer.subarray(0, bytesRead).toString('utf8')
  } finally {
    await handle.close()
  }
}

export const isPlainText = (path: string): boolean => TEXT.test(path)

/** The first words of each file, in order; empty where there are none to read. */
export async function readFileTexts(paths: readonly string[]): Promise<string[]> {
  const pictures = paths.filter((path) => PICTURE.test(path))
  const mac =
    process.platform === 'darwin'
      ? [
          ...paths.filter((path) => /\.pdf$/i.test(path)),
          ...(pictures.length <= MAX_PICTURES ? pictures : [])
        ]
      : []
  const seen = new Map<string, string>()
  if (mac.length > 0) {
    const out = await run(
      '/usr/bin/osascript',
      ['-l', 'JavaScript', '-e', MAC_SCRIPT, ...mac],
      MAC_TIMEOUT_MS
    )
    try {
      const texts = JSON.parse(out) as unknown[]
      mac.forEach((path, index) => seen.set(path, String(texts[index] ?? '')))
    } catch {
      // Stopped or refused: these are then judged by their names.
    }
  }
  return Promise.all(
    paths.map(async (path) => {
      const inside = ZIPPED[path.slice(path.lastIndexOf('.') + 1).toLowerCase()]
      if (TEXT.test(path)) {
        return head(path).catch(() => '')
      }
      if (WORDS.test(path) && process.platform === 'darwin') {
        const text = await run('/usr/bin/textutil', ['-convert', 'txt', '-stdout', path], 20_000)
        return text.slice(0, HEAD_BYTES)
      }
      if (inside && process.platform === 'darwin') {
        const xml = await run('/usr/bin/unzip', ['-p', path, inside], 20_000)
        return xml.replace(/<[^>]+>/g, ' ').slice(0, HEAD_BYTES)
      }
      return seen.get(path) ?? ''
    })
  )
}
