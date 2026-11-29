import { Page } from '@playwright/test'
import { test, expect } from '../helpers/test'
import { listRow, mainText, savedList, savedLists, seedAndOpen, trackErrors } from '../helpers/app'
import { loadFixture, slug } from '../helpers/fixtures'
import { knownBug } from '../helpers/known-bugs'
import { CASTER_CLASSES, CURRENT_AMTGARD_VERSION, MARTIAL_CLASS_SPELL_LISTS, spellById } from '../helpers/rules'

// Lists written by three generations of the app. Whatever the current build
// does with them is recorded here, so a later change in how old lists are
// treated shows up as a snapshot difference.

// Both list pages, current and legacy, always draw all four boxes. check()
// waits for each box, so the page does not have to be drawn yet when this runs.
async function showEverything(page: Page) {
  for (const label of ['show type/school', 'show incantation', 'show strips/materials', 'show range']) await page.getByLabel(label).check()
}

test.describe('lists saved before versions were tracked', () => {
  const lists = loadFixture('legacy-unversioned')
  for (const list of lists) {
    test(`${list.name} (id ${list.id}) opens read-only`, async ({ page }) => {
      const errors = trackErrors(page)
      await seedAndOpen(page, lists)
      await listRow(page, list.name).first().click()
      await expect(page).toHaveURL(new RegExp(`#/legacyListDetails/${list.id}$`))
      await expect(page.getByText('This list is out of date with the current rulebook versions and cannot be edited.')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Edit' })).toHaveCount(0)
      await showEverything(page)
      expect(await mainText(page)).toMatchSnapshot(`legacy-unversioned/${slug(list.name)}.txt`)
      expect(await savedLists(page)).toEqual(lists)
      expect(errors).toEqual([])
    })
  }
})

test.describe('lists saved as V8.6.4', () => {
  const lists = loadFixture('v8.6.4')
  for (const list of lists) {
    const isCaster = CASTER_CLASSES.includes(list.class)

    test(`${list.name} (id ${list.id}) opens as a current list`, async ({ page }) => {
      const errors = trackErrors(page)
      await seedAndOpen(page, lists)
      await listRow(page, list.name).first().click()
      await expect(page).toHaveURL(new RegExp(`#/listDetails/${list.id}$`))
      await expect(page.getByRole('button', { name: 'Edit' })).toBeVisible()
      await showEverything(page)
      expect(await mainText(page)).toMatchSnapshot(`v8.6.4/${slug(list.name)}.txt`)
      const saved = await savedList(page, list.id)
      expect(saved.version).toBe(CURRENT_AMTGARD_VERSION)
      expect({ name: saved.name, class: saved.class, maxLevel: saved.maxLevel, lookThePart: saved.lookThePart }).toEqual({
        name: list.name,
        class: list.class,
        maxLevel: list.maxLevel,
        lookThePart: list.lookThePart,
      })
      // The V8.08 migration ran at start-up. A caster list keeps every spell unless a warning names it.
      if (isCaster && !saved.migrationWarnings) expect(heldSpells(saved)).toEqual(heldSpells(list))
      expect(errors).toEqual([])
    })

    if (!isCaster) {
      test(`${list.name} (id ${list.id}) keeps its Look The Part abilities`, async ({ page }) => {
        knownBug('BUG-009')
        await seedAndOpen(page, lists)
        await listRow(page, list.name).first().click()
        await expect(page).toHaveURL(new RegExp(`#/listDetails/${list.id}$`))
        // Rebuilt from the V8.08 table, with the same choice.
        const saved = await savedList(page, list.id)
        expect(saved.lookThePartSpells.map((s: any) => s.id)).toEqual(MARTIAL_CLASS_SPELL_LISTS[list.class].lookThePartSpells.map((s: any) => s.id))
        expect(chosenNames(saved.lookThePartSpells)).toEqual(chosenNames(list.lookThePartSpells))
      })
    }
  }
})

test.describe('lists saved as V8.7', () => {
  const lists = loadFixture('v8.7')
  for (const list of lists) {
    const isCaster = CASTER_CLASSES.includes(list.class)
    test(`${list.name} (id ${list.id}) opens and edits without errors`, async ({ page }) => {
      const errors = trackErrors(page)
      await seedAndOpen(page, lists)
      await listRow(page, list.name).first().click()
      await expect(page).toHaveURL(new RegExp(`#/listDetails/${list.id}$`))
      await showEverything(page)
      expect(await mainText(page)).toMatchSnapshot(`v8.7/${slug(list.name)}.txt`)
      await page.getByRole('button', { name: 'Edit' }).click()
      await expect(page).toHaveURL(new RegExp(`#/${isCaster ? 'editList' : 'editMartialList'}/${list.id}$`))
      await expect(page.getByRole('button', { name: 'Done Editing' })).toBeVisible()
      expect(errors).toEqual([])
    })
  }

  test('looking at lists does not change what is saved', async ({ page }) => {
    await seedAndOpen(page, lists)
    // Start-up has already brought them to V8.08. Looking at them changes nothing more.
    const migrated = await savedLists(page)
    for (const list of lists) {
      await listRow(page, list.name).first().click()
      await expect(page.getByText(`Class: ${list.class}`)).toBeVisible()
      await page.getByRole('button', { name: 'Edit' }).click()
      await expect(page.getByRole('button', { name: 'Done Editing' })).toBeVisible()
      await page.goBack()
      await page.goBack()
      await expect(page).toHaveURL(/#\/$/)
    }
    const after = await savedLists(page)
    for (const [i, list] of lists.entries()) {
      expect(after[i].version, list.name).toBe(CURRENT_AMTGARD_VERSION)
      expect(after[i], list.name).toEqual(migrated[i])
    }
  })
})

test.describe('lists saved as V8.7 that V8.08 changes', () => {
  // Saved by the V8.7 build (46f4789) through e2e/tools/make-fixtures.js --migration.
  // Each one hits a case the start-up migration (src/migrateLists.ts) handles.
  const lists = loadFixture('v8.7-migration')
  const expected: Record<string, { warnings: string[]; held: Record<string, number> }> = {
    'Wizard Ward Self and limits': {
      warnings: [
        'Icy Blast (4th level): 2 of 6 removed. V8.08 allows at most 4.',
        'Shatter (4th level): 1 of 5 removed. V8.08 allows at most 4.',
        'Ward Self (5th level): V8.08 removed it from the Wizard list.',
      ],
      held: { 'Icy Blast': 4, Shatter: 4 },
    },
    'Wizard Warlock': {
      warnings: ['Force Bolt (1st level): Warlock no longer allows Magic Balls outside the Death and Flame Schools.'],
      held: { Fireball: 1, 'Lightning Bolt': 1, Warlock: 1 },
    },
    'Healer Necromancer full': {
      warnings: ['Necromancer (6th level): it now costs 2 points, and this list could not pay for it.'],
      held: { Stun: 4 },
    },
    'Healer Necromancer with room': { warnings: [], held: { Necromancer: 1, Stun: 4 } },
    'Healer limits and renames': {
      warnings: [
        'Blessing Against Harm (4th level): 1 of 3 removed. V8.08 allows at most 2.',
        'Blessed Aura (5th level): 1 of 3 removed. V8.08 allows at most 2.',
      ],
      held: { 'Blessed Aura': 2, 'Blessing Against Harm': 2, Imbue: 1 },
    },
    'Druid Avatar of Nature full': {
      warnings: ['Avatar of Nature (6th level): it now costs 2 points, and this list could not pay for it.'],
      held: { 'Harden Armor': 1, 'Toxic Blades': 4 },
    },
  }

  test('every fixture has an expectation', () => {
    expect(lists.map(l => l.name).sort()).toEqual(Object.keys(expected).sort())
  })

  for (const list of lists) {
    test(`${list.name} (id ${list.id}) opens as a V8.08 list with the expected warnings`, async ({ page }) => {
      const errors = trackErrors(page)
      const want = expected[list.name]
      await seedAndOpen(page, lists)
      await listRow(page, list.name).first().click()
      await expect(page).toHaveURL(new RegExp(`#/listDetails/${list.id}$`))
      const banner = page.getByTestId('migration-warnings')
      if (want.warnings.length) {
        await expect(banner).toContainText('This list was updated to the V8.08 rulebook. Some spells no longer fit, so they were removed and their points refunded.')
        expect((await banner.locator('p').allInnerTexts()).slice(1)).toEqual(want.warnings)
      } else {
        await expect(page.getByText(`Class: ${list.class}`)).toBeVisible()
        await expect(banner).toHaveCount(0)
      }
      await showEverything(page)
      expect(await mainText(page)).toMatchSnapshot(`v8.7-migration/${slug(list.name)}.txt`)
      const saved = await savedList(page, list.id)
      expect(saved.version).toBe(CURRENT_AMTGARD_VERSION)
      expect(saved.migrationWarnings ?? []).toEqual(want.warnings)
      expect(heldByName(saved)).toEqual(want.held)
      if (want.warnings.length) {
        await page.getByRole('button', { name: 'Got it' }).click()
        await expect(banner).toHaveCount(0)
        expect((await savedList(page, list.id)).migrationWarnings).toBeUndefined()
        await page.reload()
        await expect(page.getByText(`Class: ${list.class}`)).toBeVisible()
        await expect(banner).toHaveCount(0)
      }
      expect(errors).toEqual([])
    })
  }
})

/** [level, id, purchased] for every spell a caster list holds. */
function heldSpells(list: any): [number, number, number][] {
  return list.levels.flatMap((level: any) => level.spells.map((s: any) => [level.level, s.id, s.purchased] as [number, number, number]))
}

/** How many of each spell a caster list holds, by name. */
function heldByName(list: any): Record<string, number> {
  const out: Record<string, number> = {}
  for (const level of list.levels) for (const s of level.spells) if (s.purchased) out[spellById(s.id).name] = (out[spellById(s.id).name] || 0) + s.purchased
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)))
}

/** Names of the chosen entries. V8.08 gave some martial entries new ids, the names stay. */
function chosenNames(entries: any[] | undefined): string[] {
  return (entries || []).filter(e => e.chosen === true).map(e => spellById(e.id).name).sort()
}
