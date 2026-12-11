import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: () => '/tmp' }, ipcMain: { handle: vi.fn() }, webContents: {} }))

import { isThumbId } from './artifact-thumbs'

describe('isThumbId', () => {
  it('accepts url-safe ids and refuses anything that could leave the folder', () => {
    expect(isThumbId('5aPq2xYz9AbCdEfGhIjKlM')).toBe(true)
    expect(isThumbId('../secret')).toBe(false)
    expect(isThumbId('a/b')).toBe(false)
    expect(isThumbId(42)).toBe(false)
  })
})
