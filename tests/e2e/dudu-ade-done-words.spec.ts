// A finished Claude window says what it did even when Claude's hooks never reach the app.

import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from './helpers/orca-app'
import { ensureTerminalVisible, waitForActiveWorktree, waitForSessionReady } from './helpers/store'

// Stands in for Claude Code: it leaves the same two files, in the test's own home only.
const FAKE_CLAUDE = `
const { mkdirSync, writeFileSync } = require('node:fs')
const { userInfo, homedir } = require('node:os')
if (homedir() === userInfo().homedir) throw new Error('real home')
const root = homedir() + '/.claude', cwd = process.cwd(), sessionId = '11111111-2222-4333-8444-555555555555'
const logs = root + '/projects/' + cwd.replace(/[^a-zA-Z0-9]/g, '-')
mkdirSync(root + '/sessions', { recursive: true }); mkdirSync(logs, { recursive: true })
writeFileSync(root + '/sessions/' + process.pid + '.json', JSON.stringify({ sessionId, cwd }))
writeFileSync(logs + '/' + sessionId + '.jsonl', JSON.stringify({ type: 'assistant', timestamp: new Date().toISOString(),
  message: { role: 'assistant', model: 'claude-opus-5-6', content: [{ type: 'text', text: '숙소 후보 5곳을 비교표로 정리했습니다. 가격 순입니다.' }] } }) + '\\n')
setTimeout(() => {}, 90000)
`

test('the status board says what a finished window did', async ({ orcaPage: page }) => {
  const script = join(mkdtempSync(join(tmpdir(), 'fake-claude-')), 'claude.cjs')
  writeFileSync(script, FAKE_CLAUDE)
  await waitForSessionReady(page)
  await waitForActiveWorktree(page)
  await ensureTerminalVisible(page)
  await page
    .getByRole('button', { name: '나중에 하기' })
    .click({ timeout: 5_000 })
    .catch(() => undefined)
  await page
    .getByText('처음 둘러보기')
    .waitFor({ timeout: 5_000 })
    .catch(() => undefined)
  await page.keyboard.press('Escape')
  const terminal = page.locator('[data-board-card] .xterm').first()
  await terminal.waitFor({ timeout: 8_000 }).catch(async () => {
    await page.getByRole('button', { name: '보드', exact: true }).first().click()
  })
  await expect(async () => {
    const box = (await terminal.boundingBox())!
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await expect(page.locator('[data-board-card-focused]')).toBeVisible({ timeout: 1_500 })
  }).toPass({ timeout: 15_000 })
  await page.waitForTimeout(800)
  await page.keyboard.type(`(exec -a claude node ${script})`)
  await page.keyboard.press('Enter')
  // The user is in another app: a window on screen in front counts as seen at once.
  await page.evaluate(() => {
    document.hasFocus = () => false
  })
  // Unread is what a finished window nobody opened is marked with.
  await expect(async () => {
    await page.evaluate(() => {
      const store = window.__store!
      const tabs = Object.values(store.getState().tabsByWorktree).flat()
      store.setState({
        unreadTerminalTabs: Object.fromEntries(tabs.map((tab) => [tab.id, true as const]))
      })
    })
    await expect(
      page.getByText('완료: 숙소 후보 5곳을 비교표로 정리했습니다.').first()
    ).toBeVisible({
      timeout: 2_000
    })
  }).toPass({ timeout: 25_000 })
  await expect(page.getByText('끝났습니다. 결과를 확인해 주세요')).toHaveCount(0)
  await page.screenshot({ path: test.info().outputPath('done.png') })
})
