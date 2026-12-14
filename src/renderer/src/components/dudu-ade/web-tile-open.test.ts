import { describe, expect, it, vi } from 'vitest'

vi.mock('@/store', () => ({ useAppStore: { getState: () => ({}) } }))

describe('needsAppBrowser', () => {
  it('sends sign-in sites to the app browser and keeps local and Figma pages in the card', async () => {
    const { needsAppBrowser } = await import('./web-tile-open')
    expect(needsAppBrowser('https://docs.google.com/spreadsheets/d/abc/edit')).toBe(true)
    expect(needsAppBrowser('https://drive.google.com/drive/folders/x')).toBe(true)
    expect(needsAppBrowser('https://www.notion.so/page')).toBe(true)
    expect(needsAppBrowser('http://localhost:5173')).toBe(false)
    expect(needsAppBrowser('https://www.figma.com/design/AbC/App')).toBe(false)
    expect(needsAppBrowser('https://evilgoogle.com')).toBe(false)
    expect(needsAppBrowser('not a url')).toBe(false)
  })
})
