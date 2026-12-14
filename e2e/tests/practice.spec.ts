import { test, expect } from '../helpers/test'
import { seedAndOpen, trackErrors } from '../helpers/app'
import { loadFixture } from '../helpers/fixtures'

// Incantation practice (src/practice.ts, src/components/PracticeList.tsx):
// flash cards with the ability's name; a tap shows the incantation.

const v87 = loadFixture('v8.7')

test.describe('incantation practice', () => {
  test('a round goes through every card, and missed cards come back', async ({ page }) => {
    const errors = trackErrors(page)
    await seedAndOpen(page, v87, '/listDetails/7')
    await page.getByRole('button', { name: 'Practice', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Practice' })).toBeVisible()
    const left = page.getByText(/^\d+ cards? left$/)
    const total = Number((await left.innerText()).split(' ')[0])
    expect(total).toBeGreaterThan(5)

    // The first card: name only, then the incantation after a tap.
    const card = page.getByRole('button', { name: /\. Show the incantation$/ })
    const name = (await card.getAttribute('aria-label'))!.replace('. Show the incantation', '')
    await expect(page.getByRole('button', { name: 'Knew it' })).toHaveCount(0)
    await card.click()
    await expect(page.getByRole('button', { name: new RegExp(`^${name}: `) })).toBeVisible()
    await page.screenshot({ path: test.info().outputPath('practice.png') })
    // Not yet: it comes back, so the count stays the same.
    await page.getByRole('button', { name: 'Not yet' }).click()
    await expect(left).toHaveText(`${total} cards left`)

    // Know every card from here on.
    for (let i = 0; i < total; i++) {
      await page.getByRole('button', { name: /\. Show the incantation$/ }).click()
      await page.getByRole('button', { name: 'Knew it' }).click()
    }
    await expect(page.getByRole('status')).toHaveText(`Done. You knew ${total - 1} of ${total} the first time.`)
    await page.getByRole('button', { name: 'Practice the one you missed' }).click()
    await expect(left).toHaveText('1 card left')
    await expect(page.getByRole('button', { name: `${name}. Show the incantation` })).toBeVisible()
    await page.getByRole('button', { name: `${name}. Show the incantation` }).click()
    await page.getByRole('button', { name: 'Knew it' }).click()
    await expect(page.getByRole('status')).toHaveText('Done. You knew 1 of 1 the first time.')
    await page.getByRole('button', { name: 'Back to the list' }).click()
    await expect(page).toHaveURL(/#\/listDetails\/7$/)
    expect(errors).toEqual([])
  })

  test('a list with nothing to practice says so', async ({ page }) => {
    await seedAndOpen(page, v87, '/practice/25')
    await expect(page.getByText('This list has no incantations to practice.')).toBeVisible()
  })
})
