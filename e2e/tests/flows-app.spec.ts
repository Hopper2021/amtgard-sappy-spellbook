import { test, expect } from '../helpers/test'
import { appUrl, listRow, longPress, mainText, open, savedLists, seedAndOpen, trackErrors } from '../helpers/app'
import { emptyCasterList } from '../helpers/model'
import { newMartialList } from '../helpers/martial'
import { knownBug } from '../helpers/known-bugs'
import { PATCH_NOTES } from '../helpers/rules'

const menu = (page: any) => page.locator('nav .dropdown-toggle, nav .custom-dropdown-toggle').first()

test.describe('tips', () => {
  test('tips show on home, list and edit screens when enabled', async ({ page }) => {
    await seedAndOpen(page, [emptyCasterList(1, 'Bard', 1, false), newMartialList(2, 'Monk', 1, false)], '/', { tips: true })
    await expect(page.locator('.alert')).toContainText('Long press on a spell book to modify its base data or delete it.')
    await open(page, '/listDetails/1')
    await expect(page.locator('.alert')).toContainText('Tap any spell or ability to see its effects and limitations.')
    await open(page, '/editList/1')
    await expect(page.locator('.alert')).toContainText('Long press on any spell below to view its effects and limitations.')
    await open(page, '/editMartialList/2')
    await expect(page.locator('.alert')).toContainText('Long press on any spell or ability below to view its effects and limitations.')
  })

  test('a tip can be dismissed for the current screen', async ({ page }) => {
    await seedAndOpen(page, [], '/', { tips: true })
    await page.getByRole('button', { name: 'Close alert' }).click()
    await expect(page.locator('.alert')).toHaveCount(0)
  })

  test('Options turns tips off and on, and the setting is remembered', async ({ page }) => {
    await seedAndOpen(page, [], '/', { tips: true })
    await menu(page).click()
    await page.getByRole('button', { name: 'Options' }).click()
    await expect(page).toHaveURL(/#\/options$/)
    const showTips = page.getByLabel('Show tips')
    await expect(showTips).toBeChecked()
    await showTips.uncheck()
    expect(await page.evaluate(() => localStorage.getItem('enableTips'))).toBe('false')
    await page.getByRole('link', { name: 'Swiftgard' }).click()
    await expect(page.locator('nav.navbar')).toBeVisible()
    await expect(page.locator('.alert')).toHaveCount(0)
    await page.reload()
    await expect(page.locator('.alert')).toHaveCount(0)
    await open(page, '/options')
    await expect(page.getByLabel('Show tips')).not.toBeChecked()
    await page.getByLabel('Show tips').check()
    expect(await page.evaluate(() => localStorage.getItem('enableTips'))).toBe('true')
    await open(page, '/')
    await expect(page.locator('.alert')).toBeVisible()
  })
})

test.describe('menu pages', () => {
  test('patch notes list every release, newest first', async ({ page }) => {
    await seedAndOpen(page, [], '/patchNotes')
    const text = await mainText(page)
    expect(text).toContain('Patch Notes')
    let last = -1
    for (const note of PATCH_NOTES) {
      const at = text.indexOf(`Version: ${note.version}`)
      expect(at, `patch note ${note.version}`).toBeGreaterThan(last)
      last = at
      expect(text).toContain(note.title.replace(/\s+/g, ' ').trim())
    }
  })

  test('a patch note opens to show its details', async ({ page }) => {
    await seedAndOpen(page, [], '/patchNotes')
    const first = page.locator('.accordion').first()
    await first.locator('.accordion-button').click()
    await expect(first.locator('.accordion-body li').first()).toBeVisible()
    await expect(first.locator('.accordion-body li').first()).toHaveText(PATCH_NOTES[0].details[0])
  })

  test('the menu reaches patch notes and bug reporting', async ({ page }) => {
    await seedAndOpen(page, [])
    await menu(page).click()
    await page.locator('nav .dropdown-menu.show .dropdown-item').first().click()
    await expect(page).toHaveURL(/#\/patchNotes$/)
    await menu(page).click()
    await page.getByRole('button', { name: 'Bug reporting' }).click()
    await expect(page).toHaveURL(/#\/bugsAndFeatures$/)
    await expect(page.getByRole('link', { name: 'swiftgardapp@gmail.com' })).toHaveAttribute('href', 'mailto:swiftgardapp@gmail.com')
  })

  test('website build: the menu says Download App and patch notes link to Google Play', async ({ page }) => {
    test.skip(!!process.env.E2E_NATIVE, 'the Android build hides the Play link')
    await seedAndOpen(page, [], '/patchNotes', { tips: true })
    await menu(page).click()
    await expect(page.locator('nav .dropdown-menu.show .dropdown-item').first()).toHaveText('Download App')
    await expect(page.locator('a[href*="play.google.com/store/apps/details?id=com.swiftgard.app"]')).toBeVisible()
    // Only the app draws under the system bars (public/index.html).
    expect(await page.locator('meta[name=viewport]').getAttribute('content')).not.toContain('viewport-fit')
  })
})

test.describe('navigation', () => {
  test('the header back arrow goes back one screen at a time', async ({ page }) => {
    await seedAndOpen(page, [emptyCasterList(1, 'Bard', 2, false, 'Songs')])
    await listRow(page, 'Songs').click()
    await expect(page).toHaveURL(/#\/listDetails\/1$/)
    await page.getByRole('button', { name: 'Edit' }).click()
    await expect(page).toHaveURL(/#\/editList\/1$/)
    const back = page.locator('nav.navbar button').first()
    await back.click()
    await expect(page).toHaveURL(/#\/listDetails\/1$/)
    await back.click()
    await expect(page).toHaveURL(/#\/$/)
    await expect(listRow(page, 'Songs')).toBeVisible()
  })

  test('the browser back button goes back one screen at a time', async ({ page }) => {
    await seedAndOpen(page, [emptyCasterList(1, 'Bard', 2, false, 'Songs')])
    await listRow(page, 'Songs').click()
    await page.getByRole('button', { name: 'Edit' }).click()
    await page.goBack()
    await expect(page).toHaveURL(/#\/listDetails\/1$/)
    await page.goBack()
    await expect(page).toHaveURL(/#\/$/)
  })

  test('the Swiftgard title goes to the home screen', async ({ page }) => {
    await seedAndOpen(page, [emptyCasterList(1, 'Bard', 2, false, 'Songs')], '/patchNotes')
    await page.getByRole('link', { name: 'Swiftgard' }).click()
    await expect(listRow(page, 'Songs')).toBeVisible()
  })

  for (const route of ['/', '/createList', '/listDetails/1', '/editList/1', '/modifyList/1', '/listDetails/2', '/editMartialList/2', '/modifyList/2', '/patchNotes', '/bugsAndFeatures', '/options']) {
    test(`direct link to ${route} opens without errors`, async ({ page }) => {
      const errors = trackErrors(page)
      await seedAndOpen(page, [emptyCasterList(1, 'Healer', 3, false), newMartialList(2, 'Assassin', 6, true)], route)
      await expect(page.locator('#root > :not(nav)').first()).toBeVisible()
      expect((await mainText(page)).length).toBeGreaterThan(10)
      expect(errors).toEqual([])
    })
  }

  // Reached from a bookmark, a shared link, or the back button after a delete.
  const missing: [string, boolean][] = [
    ['/listDetails/99', true],
    ['/modifyList/99', true],
    ['/legacyListDetails/99', true],
    ['/editList/99', false],
    ['/editMartialList/99', false],
  ]
  for (const [route, blanksToday] of missing) {
    test(`a link to a list that does not exist (${route}) does not blank the app`, async ({ page }) => {
      if (blanksToday) knownBug('BUG-008')
      await seedAndOpen(page, [emptyCasterList(1, 'Healer', 3, false)])
      await page.goto(appUrl(`./#${route}`))
      await page.reload()
      await expect(page.locator('nav.navbar')).toBeVisible()
    })
  }

  test('an unknown address shows the home screen', async ({ page }) => {
    await seedAndOpen(page, [emptyCasterList(1, 'Healer', 3, false, 'Meds')], '/nowhere')
    await expect(listRow(page, 'Meds')).toBeVisible()
  })
})

test.describe('lists saved by older versions', () => {
  // The shapes older builds wrote. e2e/tests/saved-lists.spec.ts covers full fixtures.
  const unversioned = (): any => ({
    id: 1,
    name: 'Old Book',
    class: 'Wizard',
    maxLevel: 2,
    lookThePart: false,
    spells: [
      { level: 1, points: 4, spells: [{ id: 13, purchased: 1, rolledDown: { 1: 1 }, experienced: 0 }] },
      { level: 2, points: 5, spells: [] },
    ],
  })

  test('a list with no version cannot be updated from the modify screen', async ({ page }) => {
    await seedAndOpen(page, [unversioned()])
    await longPress(page, listRow(page, 'Old Book'))
    await page.locator('.modal.show').getByRole('button', { name: 'Modify' }).click()
    await expect(page.getByRole('button', { name: 'VERSION OUT OF DATE' })).toBeDisabled()
  })

  test('a list with no version can still be deleted', async ({ page }) => {
    await seedAndOpen(page, [unversioned()])
    await longPress(page, listRow(page, 'Old Book'))
    await page.locator('.modal.show').getByRole('button', { name: 'Delete' }).click()
    await page.locator('.modal.show').getByRole('button', { name: 'Delete' }).click()
    expect(await savedLists(page)).toEqual([])
  })
})
