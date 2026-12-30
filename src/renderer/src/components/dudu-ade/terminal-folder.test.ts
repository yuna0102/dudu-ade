import { expect, it } from 'vitest'
import { folderLabel } from './terminal-folder'

it('names the folder a window is in now, not the workspace it was opened in', () => {
  const root = '/Users/me/projects/desk'
  expect(folderLabel('/Users/me/projects/orcar', root, 'desk')).toBe('orcar')
  expect(folderLabel('/Users/me/projects/desk-old', root, 'desk')).toBe('desk-old')
  expect(folderLabel(`${root}/IG/`, root, 'desk')).toBe('desk/IG')
  expect(folderLabel(root, root, 'main')).toBe('main')
  expect(folderLabel(undefined, root, 'desk')).toBe('desk')
  expect(folderLabel('/', root, 'desk')).toBe('desk')
})
