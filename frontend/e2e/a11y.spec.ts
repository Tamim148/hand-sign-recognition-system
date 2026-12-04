import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const pages = ['/', '/learn', '/dictionary', '/dictionary/asl_alpha_a', '/auth/login', '/auth/signup', '/settings']

for (const path of pages) {
  test(`WCAG 2.2 AA: ${path}`, async ({ page }) => {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze()
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([])
  })
}

test('WCAG 2.2 AA: dark practice studio (live and in Bangla)', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('opensign-prefs', JSON.stringify({ state: { locale: 'bn' }, version: 0 })))
  await page.goto('/learn/bdsl/bdsl-t1-vowels/bdsl-vowels-1')
  await page.getByRole('button', { name: 'ক্যামেরা চালু করুন' }).click()
  await expect(page.getByText(/[1-9]\d* fps/)).toBeVisible({ timeout: 45_000 })
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([])
})
