import { expect, test } from '@playwright/test'
import { seedAndOpen, trackErrors } from '../helpers/app'
import type { SavedList } from '../helpers/model'

// How the list view lays out text on a narrow phone. The golden snapshots check
// the words; these check where they sit.

const healerWithWrap: SavedList = {
  id: 900,
  version: 'V8.08',
  name: 'Wrap test',
  class: 'Healer',
  maxLevel: 6,
  lookThePart: false,
  levels: [1, 2, 3, 4, 5, 6].map(level => ({
    level,
    points: level === 4 ? 1 : 5,
    spells: level === 4 ? [{ id: 119, purchased: 4, rolledDown: { 4: 4 }, experienced: 0 }] : [],
  })),
} as unknown as SavedList

test.describe('Spell lines on a narrow screen', () => {
  test.use({ viewport: { width: 320, height: 800 } })

  test('a wrapped spell line starts under the spell name, not under the count', async ({ page }) => {
    const errors = trackErrors(page)
    await seedAndOpen(page, [healerWithWrap], '/listDetails/900')
    await page.getByLabel('show range').check()
    await page.getByLabel('show strips/materials').check()

    const line = page.locator('.spell-line').first()
    await expect(line).toContainText('4x Protection from Projectiles 4/Refresh (Other)')

    const layout = await line.evaluate(el => {
      const count = el.querySelector('.spell-count')!.getBoundingClientRect()
      const name = el.querySelector('span[style*="underline"]')!.getBoundingClientRect()
      // Every line box of the text after the count, taken from the text nodes themselves.
      const range = document.createRange()
      range.setStartAfter(el.querySelector('.spell-count')!)
      range.setEndAfter(el.lastChild!)
      const lines = Array.from(range.getClientRects()).filter(r => r.width > 0)
      const firstTop = Math.min(...lines.map(r => r.top))
      const wrapped = lines.filter(r => r.top > firstTop + 2)
      return { countLeft: count.left, nameLeft: name.left, wrappedLefts: wrapped.map(r => r.left) }
    })

    expect(layout.countLeft).toBeLessThan(layout.nameLeft)
    expect(layout.wrappedLefts.length).toBeGreaterThan(0)
    for (const left of layout.wrappedLefts) expect(left).toBeGreaterThanOrEqual(layout.nameLeft - 0.5)
    expect(errors).toEqual([])
  })
})
