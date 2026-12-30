// A window opened from Cmd+N lands beside the open window whose work is most alike. The AI is a stub.

import type { Page } from '@stablyai/playwright-test'
import { expect, test } from './helpers/orca-app'
import { configureGoldenStubAgent, getGoldenStubAgentLaunchEnv } from './helpers/golden-stub-agent'
import { ensureTerminalVisible, waitForActiveWorktree, waitForSessionReady } from './helpers/store'

test.use({ launchEnv: getGoldenStubAgentLaunchEnv() })

type Spot = { x: number; y: number; w: number; h: number; area: string | null }

/** The card of the window with this name, as the board saved it. */
async function spotOf(page: Page, name: string): Promise<Spot | null> {
  return page.evaluate((wanted) => {
    const saved = JSON.parse(localStorage.getItem('dudu-ade:boards:v2') ?? '{}')
    const boards = Object.values(saved.boards ?? {}) as {
      cards: Record<string, Spot>
      categoryOf: Record<string, string | null>
    }[]
    const tabs = Object.values(window.__store!.getState().tabsByWorktree).flat() as {
      id: string
      customTitle?: string | null
    }[]
    const tab = tabs.find((entry) => entry.customTitle === wanted)
    for (const board of boards) {
      const key = Object.keys(board.cards).find((entry) => tab && entry.includes(tab.id))
      if (key) {
        return { ...board.cards[key], area: board.categoryOf[key] ?? null }
      }
    }
    return null
  }, name)
}

async function giveTask(page: Page, task: string): Promise<string> {
  const before = await titles(page)
  await page.keyboard.press('Meta+n')
  await page.getByRole('textbox', { name: '할 일' }).fill(task)
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: '시작하기' }).click()
  await expect.poll(async () => (await titles(page)).length).toBe(before.length + 1)
  const name = (await titles(page)).find((title) => !before.includes(title))!
  await expect.poll(() => spotOf(page, name), { timeout: 20_000 }).not.toBeNull()
  // The card may first show in its default place; it is moved within a second of being listed.
  await page.waitForTimeout(2_000)
  await expect(page.getByText('이 터미널은 지금 보드에 없습니다')).toHaveCount(0)
  return name
}

const titles = (page: Page): Promise<string[]> =>
  page.evaluate(() =>
    (
      Object.values(window.__store!.getState().tabsByWorktree).flat() as {
        customTitle?: string | null
      }[]
    ).flatMap((tab) => (tab.customTitle ? [tab.customTitle] : []))
  )

const gap = (a: Spot, b: Spot): number =>
  Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w), a.y - (b.y + b.h), b.y - (a.y + a.h))
const far = (a: Spot, b: Spot): number => Math.hypot(a.x - b.x, a.y - b.y)

test('a new window lands beside the one doing the most alike work', async ({ orcaPage: page }) => {
  await waitForSessionReady(page)
  await waitForActiveWorktree(page)
  await ensureTerminalVisible(page)
  await configureGoldenStubAgent(page, { agent: 'claude' })
  const pay = await giveTask(page, '결제 점검표 새로 적어 줘')
  const trip = await giveTask(page, '여행 일정표 새로 적어 줘')
  const pay2 = await giveTask(page, '결제 문구 새로 다듬어 줘')
  const trip2 = await giveTask(page, '여행 경비 새로 적어 줘')
  const spots = {
    pay: (await spotOf(page, pay))!,
    trip: (await spotOf(page, trip))!,
    pay2: (await spotOf(page, pay2))!,
    trip2: (await spotOf(page, trip2))!
  }
  console.log(JSON.stringify(spots))
  await page.screenshot({ path: test.info().outputPath('board.png') })
  expect(gap(spots.pay2, spots.pay)).toBe(32)
  expect(gap(spots.trip2, spots.trip)).toBe(32)
  expect(far(spots.trip2, spots.trip)).toBeLessThan(far(spots.trip2, spots.pay))
  expect(spots.pay2.area).toBe(spots.pay.area)
  const all = Object.values(spots)
  for (const a of all) {
    for (const b of all) {
      expect(a === b || gap(a, b) >= 32).toBe(true)
    }
  }
})
