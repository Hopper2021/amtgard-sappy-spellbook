import { expect, Page } from '@playwright/test'
import { CASTER_TABLES, casterEntry, EXPERIENCED_ID } from './rules'
import type { SavedList } from './model'

export type EditSpellRow = { name: string; purchased: number; cost: number | null; restricted: boolean }
export type EditLevel = { level: number; points: number; available: number; spells: EditSpellRow[] }
export type EditView = { mode: 'Add' | 'Remove'; heading: string; levels: EditLevel[] }

// On a device the app is not served from a base URL the runner knows, so the
// full address comes from E2E_APP_URL (https://localhost/ inside the Capacitor WebView).
export const appUrl = (path: string) => (process.env.E2E_APP_URL ? new URL(path, process.env.E2E_APP_URL).toString() : path)

/** Collects uncaught errors and console errors so a test can assert the page stayed healthy. */
export function trackErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(`pageerror: ${e.message}`))
  page.on('console', m => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`)
  })
  return errors
}

/** Lets React finish rendering and running effects after an interaction. */
export async function settle(page: Page) {
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => setTimeout(() => resolve(), 0))))
}

/**
 * Puts saved lists into the app's storage the way a returning user would have
 * them, then opens a route. Tips are off unless asked for, to keep page text
 * focused on the content under test.
 */
export async function seedAndOpen(page: Page, lists: SavedList[] | null, route = '/', options: { tips?: boolean } = {}) {
  await page.goto(appUrl('./'))
  await page.evaluate(
    ({ lists, tips }) => {
      localStorage.clear()
      if (lists) localStorage.setItem('allSpellLists', JSON.stringify(lists))
      localStorage.setItem('enableTips', tips ? 'true' : 'false')
    },
    { lists, tips: !!options.tips },
  )
  await open(page, route)
}

/** Opens a hash route with a full reload, so components read storage fresh. */
export async function open(page: Page, route: string) {
  await page.goto(appUrl(`./#${route}`))
  await page.reload()
  await page.locator('nav.navbar').waitFor()
}

export async function savedLists(page: Page): Promise<SavedList[]> {
  return page.evaluate(() => JSON.parse(localStorage.getItem('allSpellLists') || '[]'))
}

export async function savedList(page: Page, id: number): Promise<SavedList> {
  const list = (await savedLists(page)).find(l => l.id === id)
  if (!list) throw new Error(`No saved list with id ${id}`)
  return list
}

/** Visible text of the page below the header bar, with blank lines dropped. */
export async function mainText(page: Page): Promise<string> {
  const text = await page.evaluate(() => {
    const root = document.getElementById('root')!
    const nav = root.querySelector('nav.navbar') as HTMLElement | null
    const full = root.innerText
    const navText = nav ? nav.innerText : ''
    return full.startsWith(navText) ? full.slice(navText.length) : full
  })
  return text
    .split('\n')
    .map(line => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
}

// ---------- Home ----------

export const listRow = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^${escapeRegex(name)} \\(`) })

export async function longPress(page: Page, target: ReturnType<Page['locator']>, ms = 700) {
  await target.scrollIntoViewIfNeeded()
  const box = await target.boundingBox()
  if (!box) throw new Error('long press target is not visible')
  await page.mouse.move(box.x + Math.min(40, box.width / 2), box.y + box.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(ms)
  await page.mouse.up()
}

export async function createListViaUi(page: Page, options: { name?: string; className: string; level: number; lookThePart?: boolean }) {
  await page.locator('button.rounded-circle').click()
  await expect(page).toHaveURL(/#\/createList$/)
  if (options.name !== undefined) await page.getByPlaceholder('My SpellBook').fill(options.name)
  const toggles = page.locator('.dropdown-toggle')
  await toggles.nth(0).click()
  await page.locator('.dropdown-menu.show .dropdown-item').getByText(options.className, { exact: true }).click()
  await toggles.nth(1).click()
  await page.locator('.dropdown-menu.show .dropdown-item').getByText(String(options.level), { exact: true }).click()
  if (options.lookThePart) await page.locator('#lookThePartCheckbox').check()
  await page.getByRole('button', { name: 'CREATE' }).click()
  await expect(page).toHaveURL(/#\/$/)
}

// ---------- Caster edit page ----------

export async function readEdit(page: Page): Promise<EditView> {
  return page.evaluate(() => {
    const heading = (document.querySelector('h6')?.textContent || '').trim()
    const levels = Array.from(document.querySelectorAll('.accordion')).map(acc => {
      const header = (acc.querySelector('.accordion-button')?.textContent || '').replace(/\s+/g, ' ').trim()
      const m = header.match(/Level (\d+) \((-?\d+)\) available: (-?\d+)/)
      const spells = Array.from(acc.querySelectorAll('.accordion-body button')).map(button => {
        const text = (button.textContent || '').replace(/\s+/g, ' ').trim()
        const mm = text.match(/^(.*?)(?: x(\d+))?\s*\(cost: (-?\d*)\)$/)
        return {
          name: mm ? mm[1].trim() : text,
          purchased: mm && mm[2] ? Number(mm[2]) : 0,
          cost: mm && mm[3] !== '' ? Number(mm[3]) : null,
          restricted: button.classList.contains('btn-danger'),
        }
      })
      return { level: m ? Number(m[1]) : NaN, points: m ? Number(m[2]) : NaN, available: m ? Number(m[3]) : NaN, spells }
    })
    return { mode: heading.startsWith('Remove') ? 'Remove' : 'Add', heading, levels } as any
  })
}

export async function setMode(page: Page, mode: 'Add' | 'Remove') {
  const heading = (await page.locator('h6').first().textContent()) || ''
  if (!heading.startsWith(mode)) {
    await page.getByRole('button', { name: mode, exact: true }).click()
    await expect(page.locator('h6').first()).toHaveText(new RegExp(`^${mode} `))
  }
}

export async function expandAllLevels(page: Page) {
  const headers = page.locator('.accordion-button')
  const count = await headers.count()
  for (let i = 0; i < count; i++) {
    if ((await headers.nth(i).getAttribute('aria-expanded')) !== 'true') await headers.nth(i).click()
  }
  await expect(page.locator('.accordion-collapse.collapsing')).toHaveCount(0)
}

/** The Add-mode button for a spell, found by its position in the class table. */
export function addButton(page: Page, className: string, spellId: number) {
  const entry = casterEntry(className, spellId)
  return page.locator('.accordion').nth(entry.level - 1).locator('.accordion-body button').nth(entry.index)
}

/** Clicks a spell in Add mode the way a user does. Expands its level if needed. */
export async function addSpell(page: Page, className: string, spellId: number, times = 1) {
  await setMode(page, 'Add')
  const entry = casterEntry(className, spellId)
  const header = page.locator('.accordion-button').nth(entry.level - 1)
  if ((await header.getAttribute('aria-expanded')) !== 'true') {
    await header.click()
    await expect(page.locator('.accordion-collapse.collapsing')).toHaveCount(0)
  }
  const button = addButton(page, className, spellId)
  for (let i = 0; i < times; i++) {
    await button.click()
    await settle(page)
  }
}

/** Buys Experienced and applies it to the named spell through the modal. */
export async function addExperienced(page: Page, className: string, targetName: string) {
  await addSpell(page, className, EXPERIENCED_ID)
  const modal = page.locator('.modal.show')
  await expect(modal).toContainText('Apply Experience to:')
  await modal.getByRole('button', { name: new RegExp(`^${escapeRegex(targetName)} \\(`) }).click()
  await expect(page.locator('.modal.show')).toHaveCount(0)
  await settle(page)
}

/** Clicks a purchased spell in Remove mode. */
export async function removeSpell(page: Page, className: string, listId: number, spellId: number, times = 1) {
  await setMode(page, 'Remove')
  const entry = casterEntry(className, spellId)
  const header = page.locator('.accordion-button').nth(entry.level - 1)
  if ((await header.getAttribute('aria-expanded')) !== 'true') {
    await header.click()
    await expect(page.locator('.accordion-collapse.collapsing')).toHaveCount(0)
  }
  for (let i = 0; i < times; i++) {
    const list = await savedList(page, listId)
    const index = list.levels[entry.level - 1].spells.findIndex((s: any) => s.id === spellId)
    if (index < 0) throw new Error(`spell ${spellId} is not on the saved list`)
    await page.locator('.accordion').nth(entry.level - 1).locator('.accordion-body button').nth(index).click()
    await settle(page)
  }
}

/** Text of the toast currently on screen, or '' when none is showing. */
export async function toastText(page: Page): Promise<string> {
  const toasts = page.locator('.toast.show')
  const texts = await toasts.allInnerTexts()
  return texts.map(t => t.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' | ')
}

export function tableLevelOf(className: string, spellId: number): number | undefined {
  return CASTER_TABLES[className].levels.find(l => l.spells.some(s => s.id === spellId))?.level
}

export function escapeRegex(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
