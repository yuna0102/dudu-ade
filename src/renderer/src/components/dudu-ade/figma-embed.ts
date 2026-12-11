/** Figma pages refuse to load in a frame; their embed address shows the same file or frame inside one. */
export function figmaEmbedUrl(url: string): string | null {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return null
  }
  if (!/(^|\.)figma\.com$/.test(parsed.hostname) || parsed.pathname.startsWith('/embed')) {
    return null
  }
  if (!/^\/(design|file|proto|board|slides)\//.test(parsed.pathname)) {
    return null
  }
  return `https://embed.figma.com${parsed.pathname}${parsed.search ? `${parsed.search}&` : '?'}embed-host=dudu-ade`
}
