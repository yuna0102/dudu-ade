// @vitest-environment happy-dom

import type { ILink, ILinkProvider, ITerminalOptions, Terminal } from '@xterm/xterm'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  installPreviewTerminalLinks,
  openPreviewTerminalUri,
  plainClickLinkHandlers
} from './preview-terminal-links'

function makeLine(text: string, isWrapped = false) {
  return {
    isWrapped,
    length: text.length,
    translateToString: (_trimRight?: boolean, startColumn = 0, endColumn?: number) =>
      text.slice(startColumn, endColumn)
  }
}

describe('openPreviewTerminalUri', () => {
  const openUrl = vi.fn(() => Promise.resolve())
  const openFilePath = vi.fn(() => Promise.resolve(true))
  const openPath = vi.fn(() => Promise.resolve())

  beforeEach(() => {
    openUrl.mockClear()
    openFilePath.mockClear()
    openPath.mockClear()
    Object.defineProperty(window, 'api', {
      configurable: true,
      value: {
        shell: { openUrl, openFilePath, openPath }
      }
    })
  })

  it('opens http(s) URLs with shell.openUrl', () => {
    openPreviewTerminalUri('https://loopit.dance/app')
    expect(openUrl).toHaveBeenCalledWith('https://loopit.dance/app')
    expect(openFilePath).not.toHaveBeenCalled()
  })

  it('opens file:// URIs including Korean filenames with shell.openFilePath', () => {
    openPreviewTerminalUri(
      'file:///Users/dudu/projects/_out/loopit-app/1214-criteria-framework/HANDOFF_평가기준_리서치보완.md'
    )
    expect(openFilePath).toHaveBeenCalledWith(
      '/Users/dudu/projects/_out/loopit-app/1214-criteria-framework/HANDOFF_평가기준_리서치보완.md',
      'local'
    )
    expect(openUrl).not.toHaveBeenCalled()
  })

  it('strips line hashes from file:// URIs before opening', () => {
    openPreviewTerminalUri(
      'file:///Users/dudu/projects/_out/loopit-app/1214-criteria-framework/index.html#L10'
    )
    expect(openFilePath).toHaveBeenCalledWith(
      '/Users/dudu/projects/_out/loopit-app/1214-criteria-framework/index.html',
      'local'
    )
  })

  it('only reveals runnable files in Finder instead of launching them', () => {
    openPreviewTerminalUri('/Users/me/Downloads/run.command')
    openPreviewTerminalUri('file:///Applications/Evil.app')

    expect(openFilePath).not.toHaveBeenCalled()
    expect(openPath).toHaveBeenCalledWith('/Users/me/Downloads/run.command', 'local')
    expect(openPath).toHaveBeenCalledTimes(2)
  })

  it('opens local absolute paths and ignores relative paths', () => {
    openPreviewTerminalUri(
      '/Users/dudu/projects/_out/loopit-app/1214-criteria-framework/index.html'
    )
    expect(openFilePath).toHaveBeenCalledWith(
      '/Users/dudu/projects/_out/loopit-app/1214-criteria-framework/index.html',
      'local'
    )

    openFilePath.mockClear()
    openPreviewTerminalUri('relative/path.md')
    expect(openFilePath).not.toHaveBeenCalled()
    expect(openUrl).not.toHaveBeenCalled()
  })
})

describe('installPreviewTerminalLinks & plainClickLinkHandlers', () => {
  const openUrl = vi.fn(() => Promise.resolve())
  const openFilePath = vi.fn(() => Promise.resolve(true))

  beforeEach(() => {
    openUrl.mockClear()
    openFilePath.mockClear()
    Object.defineProperty(window, 'api', {
      configurable: true,
      value: {
        shell: { openUrl, openFilePath }
      }
    })
  })

  it('opens OSC 8 file:// links and plain absolute paths on plain left click in board cards', () => {
    const providers: ILinkProvider[] = []
    const lines = [
      makeLine(
        '경로: /Users/dudu/projects/_out/loopit-app/1214-criteria-framework/HANDOFF_평가기준_리서치보완.md'
      )
    ]
    const terminal = {
      element: document.createElement('div'),
      options: {} as ITerminalOptions,
      buffer: {
        active: {
          length: lines.length,
          getLine: (index: number) => lines[index]
        }
      },
      clearSelection: vi.fn(),
      loadAddon: vi.fn(),
      registerLinkProvider: vi.fn((provider: ILinkProvider) => {
        providers.push(provider)
        return { dispose: vi.fn() }
      })
    } as unknown as Terminal

    installPreviewTerminalLinks(terminal, plainClickLinkHandlers)

    const clickEvent = new MouseEvent('click', { button: 0 })
    terminal.options.linkHandler?.activate(
      clickEvent,
      'file:///Users/dudu/projects/_out/loopit-app/1214-criteria-framework/index.html',
      { start: { x: 1, y: 1 }, end: { x: 10, y: 1 } }
    )
    expect(openFilePath).toHaveBeenCalledWith(
      '/Users/dudu/projects/_out/loopit-app/1214-criteria-framework/index.html',
      'local'
    )

    openFilePath.mockClear()
    expect(providers.length).toBe(1)
    let provided: ILink[] | undefined
    providers[0].provideLinks(1, (links) => {
      provided = links
    })
    expect(provided).toHaveLength(1)
    provided?.[0].activate(clickEvent, provided[0].text)
    expect(openFilePath).toHaveBeenCalledWith(
      '/Users/dudu/projects/_out/loopit-app/1214-criteria-framework/HANDOFF_평가기준_리서치보완.md',
      'local'
    )
  })
})
