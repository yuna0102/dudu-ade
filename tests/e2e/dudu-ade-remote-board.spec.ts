// The Dudu ADE board on one Mac working the terminals of another, across a dropped link.
import type { Locator, Page } from '@stablyai/playwright-test'
import { decodePairingOffer, encodePairingOffer } from '../../src/shared/pairing'
import { startFreezableTcpProxy, type FreezableTcpProxy } from './helpers/freezable-tcp-proxy'
import {
  launchHeadlessPairedRuntimeHost,
  type HeadlessPairedRuntimeHost
} from './helpers/headless-paired-runtime-host'
import { expect, test } from './helpers/orca-app'
import { waitForWorktree } from './helpers/paired-desktop-server-terminal-tab'
import {
  createRuntimeDesktopPairingOffer,
  launchPairedElectronClient,
  type PairedElectronClient
} from './helpers/paired-electron-client'
import { waitForActiveWorktree, ensureTerminalVisible } from './helpers/store'
import { waitForActivePanePtyId, waitForActiveTerminalManager } from './helpers/terminal'

const HOST_NAME = '맥 스튜디오'

async function hostText(host: HeadlessPairedRuntimeHost, handle: string): Promise<string> {
  const read = await host.client.call<{ terminal: { tail: string[] } }>('terminal.read', {
    terminal: handle,
    limit: 400
  })
  return read.result.terminal.tail.join('\n')
}

async function createHostTerminal(
  host: HeadlessPairedRuntimeHost,
  worktreeId: string,
  title: string
): Promise<string> {
  const created = await host.client.call<{ terminal: { handle: string } }>('terminal.create', {
    worktree: `id:${worktreeId}`,
    title,
    presentation: 'background'
  })
  return created.result.terminal.handle
}

const cardNamed = (page: Page, name: string): Locator =>
  page.locator('[data-board-card]:has([data-board-card-header])').filter({ hasText: name })

async function openHostBoard(page: Page): Promise<void> {
  // A new Mac starts with the set-up guide, then the first tour, which opens the board.
  await page.getByRole('button', { name: '나중에 하기' }).click()
  await page.getByRole('button', { name: '안내 닫기' }).click()
  // The only paired Mac opens by itself.
  await expect(page.getByRole('button', { name: new RegExp(HOST_NAME) })).toBeVisible()
}

async function focusCard(card: Locator): Promise<void> {
  await card.locator('[data-board-terminal-locked]').click()
  await expect(card.locator('[data-board-terminal-locked]')).toHaveCount(0)
}

const lines = (text: string, line: string): number =>
  text.split('\n').filter((entry) => entry.trim() === line).length

test('works another Mac’s terminals from the board, and carries on after the link drops', async ({
  testRepoPath
}, testInfo) => {
  test.setTimeout(240_000)
  const host = await launchHeadlessPairedRuntimeHost({
    extraEnv: { SHELL: '/bin/bash', BASH_SILENCE_DEPRECATION_WARNING: '1' }
  })
  let proxy: FreezableTcpProxy | null = null
  let client: PairedElectronClient | null = null
  try {
    const added = await host.client.call<{ repo: { id: string } }>('repo.add', {
      path: testRepoPath,
      kind: 'git'
    })
    const worktreeId = await waitForWorktree(host, added.result.repo.id)
    const build = await createHostTerminal(host, worktreeId, '개발')
    await createHostTerminal(host, worktreeId, '검수')

    const offer = decodePairingOffer(host.offer.pairingUrl)
    const endpoint = new URL(offer.endpoint)
    proxy = await startFreezableTcpProxy(endpoint.hostname, Number(endpoint.port))
    endpoint.port = String(proxy.port)
    client = await launchPairedElectronClient(
      { pairingUrl: encodePairingOffer({ ...offer, endpoint: endpoint.toString() }) },
      testInfo,
      HOST_NAME
    )
    const { page } = client

    await openHostBoard(page)
    const card = cardNamed(page, '개발')
    await expect(card).toBeVisible({ timeout: 30_000 })
    await expect(cardNamed(page, '검수')).toBeVisible()
    await expect(card.locator('.xterm-screen')).toBeVisible({ timeout: 30_000 })

    // Typing on this Mac runs on the other one, once.
    await focusCard(card)
    await page.keyboard.insertText('echo BOARD_$((40+2))')
    await page.keyboard.press('Enter')
    await expect.poll(async () => lines(await hostText(host, build), 'BOARD_42')).toBe(1)
    await expect(card.locator('.xterm-screen')).toContainText('BOARD_42')
    await page.screenshot({ path: testInfo.outputPath('1-connected.png') })

    // The link goes; what is typed now waits, with an Enter that must not answer a changed screen.
    proxy.cut('reset')
    await expect(card.getByRole('status')).toBeVisible({ timeout: 30_000 })
    await page.keyboard.insertText('echo AWAY_$((40+2))')
    await page.keyboard.press('Enter')
    await expect(card.getByRole('status')).toContainText('보관하고 있습니다')
    await host.client.call('terminal.send', {
      terminal: build,
      text: 'echo MEANWHILE',
      enter: true
    })
    await expect(page.getByText('마지막으로 본 카드를 표시하며')).toBeVisible({ timeout: 30_000 })
    await page.screenshot({ path: testInfo.outputPath('2-link-lost.png') })

    proxy.restore()
    const send = card.getByRole('button', { name: '보내기', exact: true })
    await expect(send).toBeVisible({ timeout: 60_000 })
    await expect(card.locator('.xterm-screen')).toContainText('MEANWHILE')
    // The question must not cover the screen it asks about.
    const notice = (await card.getByRole('status').boundingBox())!
    const screen = (await card.locator('.xterm-screen').boundingBox())!
    expect(notice.y + notice.height).toBeLessThanOrEqual(screen.y + 1)
    await expect(page.getByText('마지막으로 본 카드를 표시하며')).toHaveCount(0, {
      timeout: 20_000
    })
    expect(lines(await hostText(host, build), 'AWAY_42')).toBe(0)
    await page.screenshot({ path: testInfo.outputPath('3-asks-before-sending.png') })
    await send.click()
    await expect.poll(async () => lines(await hostText(host, build), 'AWAY_42')).toBe(1)
    await expect(page.getByText('마지막으로 본 카드를 표시하며')).toHaveCount(0, {
      timeout: 20_000
    })

    // This Mac's own board was never touched.
    await page.getByRole('button', { name: HOST_NAME }).first().click()
    await page.getByRole('menuitem', { name: '이 맥' }).click()
    await expect(cardNamed(page, '개발')).toHaveCount(0)
    await page.screenshot({ path: testInfo.outputPath('4-this-mac.png') })
  } finally {
    await client?.dispose()
    await proxy?.close()
    await host.dispose()
  }
})

test('borrows the size of a Mac that shows its own window, and gives it back', async ({
  orcaPage
}, testInfo) => {
  test.setTimeout(120_000)
  await waitForActiveWorktree(orcaPage)
  await ensureTerminalVisible(orcaPage)
  await waitForActiveTerminalManager(orcaPage)
  await waitForActivePanePtyId(orcaPage)
  const hostColumns = (): Promise<number> =>
    orcaPage.evaluate(() => {
      const state = window.__store!.getState()
      const manager = window.__paneManagers?.get(state.activeTabId ?? '')
      return manager?.getActivePane?.()?.terminal.cols ?? 0
    })
  const own = await hostColumns()
  expect(own).toBeGreaterThan(0)
  const client = await launchPairedElectronClient(
    await createRuntimeDesktopPairingOffer(orcaPage),
    testInfo,
    HOST_NAME
  )
  try {
    const { page } = client
    await openHostBoard(page)
    const card = page.locator('[data-board-card]:has([data-board-card-header])').first()
    await expect(card.locator('.xterm-screen')).toBeVisible({ timeout: 30_000 })
    // Looking and typing never resize the other Mac.
    await focusCard(card)
    await page.keyboard.insertText('echo hello')
    await page.keyboard.press('Enter')
    await expect(card.locator('.xterm-screen')).toContainText('hello')
    expect(await hostColumns()).toBe(own)

    await card.getByRole('button', { name: /이 맥 크기에 맞추기/ }).click()
    await expect.poll(hostColumns, { timeout: 15_000 }).not.toBe(own)
    await page.screenshot({ path: testInfo.outputPath('5-fitted.png') })
    await card.getByRole('button', { name: '원래 맥 크기로 되돌리기' }).click()
    await expect.poll(hostColumns, { timeout: 15_000 }).toBe(own)
    await expect(card.locator('.xterm-screen')).toContainText('hello')
  } finally {
    await client.dispose()
  }
})
