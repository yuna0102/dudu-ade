import { expect, it } from 'vitest'
import { attachmentOf, linksIn } from './use-attachments'

it('names files and links, and takes only text that is nothing but links', () => {
  expect(attachmentOf('/a/기획안.pdf').name).toBe('기획안.pdf')
  expect(attachmentOf('https://www.figma.com/design/abc').name).toBe('figma.com/abc')
  expect(linksIn('https://a.com/x\nhttps://b.com')).toEqual(['https://a.com/x', 'https://b.com'])
  expect(linksIn('https://a.com 이거 봐 줘')).toEqual([])
  expect(linksIn('https://')).toEqual([])
  expect(linksIn('')).toEqual([])
})
