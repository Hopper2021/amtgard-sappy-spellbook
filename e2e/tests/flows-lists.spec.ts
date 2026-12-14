import { test, expect } from '../helpers/test'
import { appUrl, createListViaUi, listRow, longPress, mainText, open, savedLists, seedAndOpen, trackErrors } from '../helpers/app'
import { emptyCasterList, startingPoints } from '../helpers/model'
import { knownBug } from '../helpers/known-bugs'
import { ALL_CLASSES, CASTER_CLASSES, CURRENT_AMTGARD_VERSION, CURRENT_AMTGARD_VERSION_NAME, MARTIAL_CLASS_SPELL_LISTS } from '../helpers/rules'

test.describe('home screen', () => {
  test('first visit shows the empty state and turns tips on', async ({ page }) => {
    const errors = trackErrors(page)
    await page.goto(appUrl('./'))
    await expect(page.getByText('No Spell Books Found')).toBeVisible()
    await expect(page.getByText('Long press on a spell book to modify its base data or delete it.')).toBeVisible()
    expect(await page.evaluate(() => localStorage.getItem('enableTips'))).toBe('true')
    expect(errors).toEqual([])
  })

  test('the round plus button opens the create screen', async ({ page }) => {
    await seedAndOpen(page, [])
    await page.locator('button.rounded-circle').click()
    await expect(page).toHaveURL(/#\/createList$/)
    await expect(page.getByRole('button', { name: 'CREATE' })).toBeVisible()
    await expect(page.getByRole('button', { name: CURRENT_AMTGARD_VERSION_NAME })).toBeVisible()
  })
})

test.describe('create a list', () => {
  for (const [i, className] of ALL_CLASSES.entries()) {
    const level = (i % 6) + 1
    const lookThePart = i % 2 === 1
    test(`${className}, level ${level}${lookThePart ? ', Look The Part' : ''}`, async ({ page }) => {
      const errors = trackErrors(page)
      await seedAndOpen(page, [])
      await createListViaUi(page, { name: `My ${className}`, className, level, lookThePart })
      await expect(listRow(page, `My ${className}`)).toHaveText(`My ${className} (${className}, level ${level})`)

      const [saved] = await savedLists(page)
      expect(saved).toMatchObject({ id: 1, version: CURRENT_AMTGARD_VERSION, name: `My ${className}`, class: className, maxLevel: level, lookThePart })
      if (CASTER_CLASSES.includes(className)) {
        expect(saved.levels).toEqual(startingPoints(level, lookThePart).map((points, idx) => ({ level: idx + 1, points, spells: [] })))
      } else {
        const table = MARTIAL_CLASS_SPELL_LISTS[className]
        expect(saved.levels).toEqual(JSON.parse(JSON.stringify(table.levels.filter((l: any) => l.level <= level))))
        expect(saved.lookThePartSpells).toEqual(JSON.parse(JSON.stringify(table.lookThePartSpells || [])))
      }

      // The new list opens without errors.
      await listRow(page, `My ${className}`).click()
      await expect(page).toHaveURL(/#\/listDetails\/1$/)
      await expect(page.getByText(`Class: ${className}`)).toBeVisible()
      expect(errors).toEqual([])
    })
  }

  test('a blank name falls back to "My SpellBook"', async ({ page }) => {
    await seedAndOpen(page, [])
    await createListViaUi(page, { className: 'Bard', level: 6 })
    await expect(listRow(page, 'My SpellBook')).toBeVisible()
  })

  test('a second list gets the next id and both are listed', async ({ page }) => {
    await seedAndOpen(page, [])
    await createListViaUi(page, { name: 'First', className: 'Healer', level: 2 })
    await createListViaUi(page, { name: 'Second', className: 'Scout', level: 5 })
    expect((await savedLists(page)).map(l => [l.id, l.name])).toEqual([[1, 'First'], [2, 'Second']])
    await expect(listRow(page, 'First')).toBeVisible()
    await expect(listRow(page, 'Second')).toBeVisible()
  })

  test('picking the level before the class still builds the right levels', async ({ page }) => {
    await seedAndOpen(page, [])
    await page.locator('button.rounded-circle').click()
    const toggles = page.locator('.dropdown-toggle')
    await toggles.nth(1).click()
    await page.locator('.dropdown-menu.show .dropdown-item').getByText('3', { exact: true }).click()
    await page.locator('#lookThePartCheckbox').check()
    await toggles.nth(0).click()
    await page.locator('.dropdown-menu.show .dropdown-item').getByText('Wizard', { exact: true }).click()
    await page.getByRole('button', { name: 'CREATE' }).click()
    const [saved] = await savedLists(page)
    expect(saved.levels).toEqual([
      { level: 1, points: 5, spells: [] },
      { level: 2, points: 5, spells: [] },
      { level: 3, points: 6, spells: [] },
    ])
  })
})

test.describe('modify and delete a list', () => {
  const twoLists = () => [emptyCasterList(1, 'Wizard', 4, false, 'Alpha'), emptyCasterList(2, 'Bard', 2, false, 'Beta')]

  test('long press opens the Modify / Delete menu', async ({ page }) => {
    await seedAndOpen(page, twoLists())
    await longPress(page, listRow(page, 'Alpha'))
    const modal = page.locator('.modal.show')
    await expect(modal).toContainText('Alpha')
    await expect(modal.getByRole('button', { name: 'Modify' })).toBeVisible()
    await expect(modal.getByRole('button', { name: 'Delete' })).toBeVisible()
  })

  test('rename keeps spells and points', async ({ page }) => {
    const lists = twoLists()
    lists[0].levels[0] = { level: 1, points: 4, spells: [{ id: 13, purchased: 1, rolledDown: { 1: 1 }, experienced: 0 }] }
    await seedAndOpen(page, lists)
    await longPress(page, listRow(page, 'Alpha'))
    await page.locator('.modal.show').getByRole('button', { name: 'Modify' }).click()
    await expect(page).toHaveURL(/#\/modifyList\/1$/)
    await expect(page.getByPlaceholder('My SpellBook')).toHaveValue('Alpha')
    await page.getByPlaceholder('My SpellBook').fill('Renamed')
    await page.getByRole('button', { name: 'Update' }).click()
    await expect(page).toHaveURL(/#\/$/)
    await expect(listRow(page, 'Renamed')).toHaveText('Renamed (Wizard, level 4)')
    const saved = await savedLists(page)
    expect(saved[0].levels[0]).toEqual(lists[0].levels[0])
    expect(saved[1]).toEqual(lists[1])
  })

  test('the class cannot be changed on the modify screen', async ({ page }) => {
    await seedAndOpen(page, twoLists(), '/modifyList/1')
    await expect(page.getByRole('button', { name: 'Wizard' })).toBeDisabled()
  })

  test('changing the level warns, then resets spells and points', async ({ page }) => {
    const lists = twoLists()
    lists[0].levels[0] = { level: 1, points: 4, spells: [{ id: 13, purchased: 1, rolledDown: { 1: 1 }, experienced: 0 }] }
    await seedAndOpen(page, lists, '/modifyList/1')
    await page.getByRole('button', { name: '4', exact: true }).click()
    await page.locator('.dropdown-menu.show .dropdown-item').getByText('6', { exact: true }).click()
    await expect(page.locator('.alert-warning')).toContainText('Changing your level will completely reset your spell choices and points.')
    await page.getByRole('button', { name: 'Update' }).click()
    const [saved] = await savedLists(page)
    expect(saved.maxLevel).toBe(6)
    expect(saved.levels).toEqual(startingPoints(6, false).map((points, idx) => ({ level: idx + 1, points, spells: [] })))
  })

  test('turning Look The Part on for a caster adds the extra point at the top level', async ({ page }) => {
    knownBug('BUG-004')
    await seedAndOpen(page, twoLists(), '/modifyList/1')
    await page.locator('#lookThePartCheckbox').check()
    await page.getByRole('button', { name: 'Update' }).click()
    const [saved] = await savedLists(page)
    expect(saved.lookThePart).toBe(true)
    expect(saved.levels.map((l: any) => l.points)).toEqual(startingPoints(4, true))
  })

  test('turning Look The Part off for a caster takes the extra point back', async ({ page }) => {
    knownBug('BUG-004')
    await seedAndOpen(page, [emptyCasterList(1, 'Wizard', 4, true, 'Alpha')], '/modifyList/1')
    await page.locator('#lookThePartCheckbox').uncheck()
    await page.getByRole('button', { name: 'Update' }).click()
    const [saved] = await savedLists(page)
    expect(saved.lookThePart).toBe(false)
    expect(saved.levels.map((l: any) => l.points)).toEqual(startingPoints(4, false))
  })

  test('delete asks for confirmation and removes only that list', async ({ page }) => {
    await seedAndOpen(page, twoLists())
    await longPress(page, listRow(page, 'Alpha'))
    await page.locator('.modal.show').getByRole('button', { name: 'Delete' }).click()
    const confirm = page.locator('.modal.show')
    await expect(confirm).toContainText('Are you sure you want to delete Alpha?')
    await confirm.getByRole('button', { name: 'Delete' }).click()
    await expect(listRow(page, 'Alpha')).toHaveCount(0)
    await expect(listRow(page, 'Beta')).toBeVisible()
    expect((await savedLists(page)).map(l => l.name)).toEqual(['Beta'])
  })

  test('cancelling the delete keeps the list', async ({ page }) => {
    await seedAndOpen(page, twoLists())
    await longPress(page, listRow(page, 'Beta'))
    await page.locator('.modal.show').getByRole('button', { name: 'Delete' }).click()
    await page.locator('.modal.show').getByRole('button', { name: 'Cancel' }).click()
    await expect(page.locator('.modal.show')).toHaveCount(0)
    expect((await savedLists(page)).map(l => l.name)).toEqual(['Alpha', 'Beta'])
  })

  test('a new list after a delete does not reuse an id still in use', async ({ page }) => {
    await seedAndOpen(page, twoLists())
    await longPress(page, listRow(page, 'Alpha'))
    await page.locator('.modal.show').getByRole('button', { name: 'Delete' }).click()
    await page.locator('.modal.show').getByRole('button', { name: 'Delete' }).click()
    await createListViaUi(page, { name: 'Gamma', className: 'Druid', level: 1 })
    const ids = (await savedLists(page)).map(l => l.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  test('a deleted list takes its use mode counts and options with it, and its id is not used again', async ({ page }) => {
    await seedAndOpen(page, twoLists())
    const beta = (await savedLists(page)).find(l => l.name === 'Beta')!
    await page.evaluate(id => {
      localStorage.setItem('swiftgardUse', JSON.stringify({ version: 1, open: id, lists: { [id]: { used: {}, life: 3, changedAt: Date.now() } } }))
      const options = JSON.parse(localStorage.getItem('swiftgardOptions') || '{}')
      localStorage.setItem('swiftgardOptions', JSON.stringify({ ...options, lists: { [id]: { use: { incantation: 'off' } } } }))
    }, beta.id)
    await longPress(page, listRow(page, 'Beta'))
    await page.locator('.modal.show').getByRole('button', { name: 'Delete' }).click()
    await page.locator('.modal.show').getByRole('button', { name: 'Delete' }).click()
    await expect(listRow(page, 'Beta')).toHaveCount(0)
    const left = await page.evaluate(() => ({
      use: JSON.parse(localStorage.getItem('swiftgardUse') || '{}'),
      options: JSON.parse(localStorage.getItem('swiftgardOptions') || '{}'),
    }))
    expect(left.use.open).toBe(null)
    expect(left.use.lists).toEqual({})
    expect(left.options.lists[String(beta.id)]).toBeUndefined()
    await createListViaUi(page, { name: 'Gamma', className: 'Druid', level: 1 })
    const gamma = (await savedLists(page)).find(l => l.name === 'Gamma')!
    expect(gamma.id).toBe(beta.id + 1)
  })
})

test.describe('persistence', () => {
  test('lists survive a reload and a fresh visit', async ({ page }) => {
    await seedAndOpen(page, [])
    await createListViaUi(page, { name: 'Keeper', className: 'Healer', level: 3, lookThePart: true })
    const before = await savedLists(page)
    await page.reload()
    await expect(listRow(page, 'Keeper')).toBeVisible()
    await open(page, '/listDetails/1')
    expect(await mainText(page)).toContain('L1: 5,L2: 5,L3: 6,')
    expect(await savedLists(page)).toEqual(before)
  })
})
