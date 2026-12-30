// The folder on a board card follows the terminal, not the workspace the terminal was opened in.

import { mkdtempSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import type { Page } from '@stablyai/playwright-test'
import { expect, test } from './helpers/orca-app'
import { ensureTerminalVisible, waitForActiveWorktree, waitForSessionReady } from './helpers/store'

const temp = (name: string): string => realpathSync(mkdtempSync(join(tmpdir(), name)))

async function type(page: Page, line: string): Promise<void> {
  await page.keyboard.type(line)
  await page.keyboard.press('Enter')
}

const folderOn = (page: Page, path: string) =>
  expect(page.locator(`[data-board-card-header] span[title="${path}"]`)).toHaveText(
    basename(path),
    { timeout: 20_000 }
  )

test('a card shows the folder its window moved to', async ({ orcaPage: page }) => {
  const [moved, agent] = [temp('moved-'), temp('agent-')]
  await waitForSessionReady(page)
  await waitForActiveWorktree(page)
  await ensureTerminalVisible(page)
  const setup = page.getByRole('button', { name: '나중에 하기' })
  await setup.click({ timeout: 5_000 }).catch(() => undefined)
  // A first run starts on the board, with the tour over it.
  await page
    .getByText('처음 둘러보기')
    .waitFor({ timeout: 5_000 })
    .catch(() => undefined)
  await page.keyboard.press('Escape')
  const terminal = page.locator('[data-board-card] .xterm').first()
  // The entry closes a board that is open, so it is pressed only when no card comes up by itself.
  await terminal.waitFor({ timeout: 8_000 }).catch(async () => {
    await page.getByRole('button', { name: '보드', exact: true }).first().click()
  })
  await terminal.waitFor()
  // A cover takes the first click and hands the card the keyboard; it also zooms the board in.
  const box = (await terminal.boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(page.locator('[data-board-card-focused]')).toBeVisible()
  await page.waitForTimeout(800)
  await type(page, `cd ${moved}`)
  await folderOn(page, moved)

  // The prompt does not return after this cd, so only the agent's own process tells where it is.
  await type(page, `cd ${agent} && (exec -a claude node -e 'setTimeout(() => {}, 60000)')`)
  await folderOn(page, agent)
})
