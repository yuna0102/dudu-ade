import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  app: { getPath: () => '/tmp' },
  ipcMain: { handle: vi.fn() },
  webContents: {}
}))

import { isThumbId } from './artifact-thumbs'

describe('isThumbId', () => {
  it('accepts url-safe ids and refuses anything that could leave the folder', () => {
    expect(isThumbId('5aPq2xYz9AbCdEfGhIjKlM')).toBe(true)
    expect(isThumbId('../secret')).toBe(false)
    expect(isThumbId('a/b')).toBe(false)
    expect(isThumbId(42)).toBe(false)
  })

  it('spots not-found and no-access pages', async () => {
    const { isErrorPageText } = await import('./artifact-thumbs')
    expect(isErrorPageText('Claude 페이지를 찾을 수 없습니다')).toBe(true)
    expect(isErrorPageText('This page could not be found')).toBe(true)
    expect(isErrorPageText('댄스와 소속감 가설 리서치 맵')).toBe(false)
  })
})
