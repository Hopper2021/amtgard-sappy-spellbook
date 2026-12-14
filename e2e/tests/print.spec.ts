import { Page } from '@playwright/test'
import { test, expect } from '../helpers/test'
import { seedAndOpen, trackErrors } from '../helpers/app'
import { loadFixture } from '../helpers/fixtures'
import { emptyCasterList } from '../helpers/model'
import { CASTER_TABLES } from '../helpers/rules'

// Print mode (src/print.ts, src/components/PrintList.tsx): a list as a card in
// black ink, at real size, in five sizes. The tests print the preview's own
// document to PDF and read the page sizes back.

const v87 = loadFixture('v8.7')
const preview = (page: Page) => page.frameLocator('iframe[title="Print preview"]')

async function openPrint(page: Page, id: number) {
  await seedAndOpen(page, v87, `/listDetails/${id}`)
  await page.getByRole('button', { name: 'Print', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Print' })).toBeVisible()
  await expect(preview(page).locator('.face').first()).toBeVisible()
}

/** Makes the Print button hand its document to the test instead of opening the print dialog. */
async function catchPrint(page: Page) {
  await page.evaluate(() => {
    ;(window as any).__printed = []
    const append = Node.prototype.appendChild
    Node.prototype.appendChild = function <T extends Node>(this: Node, node: T): T {
      const added = append.call(this, node) as T
      if (node instanceof HTMLIFrameElement && node.contentWindow) {
        const w = node.contentWindow as any
        w.print = () => (window as any).__printed.push(w.document.documentElement.outerHTML)
      }
      return added
    }
  })
}

/** Presses Print, prints the document it makes to PDF, and returns each page's size in inches. */
async function pdfPages(page: Page): Promise<{ w: number; h: number }[]> {
  await catchPrint(page)
  await page.getByRole('button', { name: 'Print', exact: true }).click()
  await expect.poll(() => page.evaluate(() => (window as any).__printed.length)).toBe(1)
  const html: string = await page.evaluate(() => (window as any).__printed[0])
  const other = await page.context().newPage()
  await other.setContent(html!)
  const pdf = (await other.pdf({ preferCSSPageSize: true, printBackground: true })).toString('latin1')
  await other.close()
  const boxes = [...pdf.matchAll(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)\s*\]/g)]
  return boxes.map(m => ({ w: Math.round((Number(m[1]) / 72) * 100) / 100, h: Math.round((Number(m[2]) / 72) * 100) / 100 }))
}

test.describe('print mode', () => {
  test('opens with a 3 x 5 card cut from a Letter sheet, in black ink', async ({ page }) => {
    const errors = trackErrors(page)
    await openPrint(page, 7)
    await expect(page.getByLabel('Size', { exact: true })).toHaveValue('3x5')
    await expect(page.getByText('3 x 5 index card: names, uses, range, incantations and the Charge line.')).toBeVisible()
    await expect(page.getByText(/^Text [\d.]+ pt, (one side|two sides)\.$/)).toBeVisible()
    const card = preview(page).locator('.face').first()
    await expect(card).toContainText('Wizard 6, Wizard L6 LTP, Look The Part')
    await expect(card).toContainText('Amtgard')
    await expect(card).toContainText('Per Life back when you respawn')
    await expect(card).toContainText('Dispel Magic')
    await expect(preview(page).locator('.ft')).toContainText('Out of battle I pause to rest,')
    // Nothing on the card is coloured or filled.
    const colours = await preview(page).locator('.face *').evaluateAll(els =>
      els.flatMap(el => {
        const s = getComputedStyle(el)
        return [s.color, s.backgroundColor].filter(c => c !== 'rgb(0, 0, 0)' && c !== 'rgba(0, 0, 0, 0)')
      }),
    )
    expect(colours).toEqual([])
    expect(await pdfPages(page)).toEqual([{ w: 8.5, h: 11 }])
    await page.screenshot({ path: test.info().outputPath('print-3x5.png'), fullPage: true })
    expect(errors).toEqual([])
  })

  test('every size and paper prints at its real size', async ({ page }) => {
    await openPrint(page, 5)
    await page.getByLabel('Paper').selectOption('a4')
    // A4 is 8.27 x 11.69 in. Chrome rounds the page to whole CSS pixels.
    const [a4] = await pdfPages(page)
    expect(a4.w).toBeCloseTo(8.27, 1)
    expect(a4.h).toBeCloseTo(11.69, 1)
    await page.getByLabel('Paper').selectOption('letter')
    await page.getByLabel('Print on').selectOption('card')
    const cardPages = await pdfPages(page)
    expect(cardPages.length).toBeGreaterThanOrEqual(1)
    for (const p of cardPages) expect(p).toEqual({ w: 5, h: 3 })
    await page.getByLabel('Size', { exact: true }).selectOption('wallet')
    for (const p of await pdfPages(page)) expect(p).toEqual({ w: 3.5, h: 2 })
    await page.getByLabel('Size', { exact: true }).selectOption('4x6')
    for (const p of await pdfPages(page)) expect(p).toEqual({ w: 6, h: 4 })
    await page.getByLabel('Size', { exact: true }).selectOption('half')
    await expect(page.getByLabel('Print on')).toHaveCount(0)
    expect(await pdfPages(page)).toEqual([{ w: 8.5, h: 11 }])
    await page.getByLabel('Size', { exact: true }).selectOption('full')
    await expect(page.getByText('Full page: names, uses, range, materials, type and school, incantations, rules text and the Charge line.')).toBeVisible()
    for (const p of await pdfPages(page)) expect(p).toEqual({ w: 8.5, h: 11 })
    await expect(preview(page).locator('.ex').first()).toContainText('E: ')
  })

  test('the choices are kept for next time', async ({ page }) => {
    await openPrint(page, 7)
    await page.getByLabel('Size', { exact: true }).selectOption('4x6')
    await page.getByLabel('Uses shown as').selectOption('number')
    await page.goto(page.url().replace('/print/7', '/print/8'))
    await page.reload()
    await expect(page.getByLabel('Size', { exact: true })).toHaveValue('4x6')
    await expect(page.getByLabel('Uses shown as')).toHaveValue('number')
    await expect(preview(page).locator('.r .tk').first()).toBeHidden()
  })

  test('a list that does not fit says so', async ({ page }) => {
    // Every Wizard spell, once each: far more than a wallet card holds with incantations.
    const everything = emptyCasterList(1, 'Wizard', 6, false, 'Every Wizard spell')
    everything.levels.forEach(level => {
      const table = CASTER_TABLES.Wizard.levels.find(l => l.level === level.level)
      level.spells = (table?.spells ?? []).map((spell: any) => ({ id: spell.id, purchased: 1, rolledDown: {}, experienced: 0 }))
    })
    await seedAndOpen(page, [everything], '/print/1')
    await page.getByLabel('Size', { exact: true }).selectOption('wallet')
    await page.getByLabel('Incantations').selectOption('on')
    await expect(page.getByRole('alert')).toHaveText('This does not fit at a readable size. Pick a bigger size or turn incantations off.')
  })

  test('a martial card has its equipment and the wallet card fits', async ({ page }) => {
    await openPrint(page, 21)
    await expect(preview(page).locator('.face').first()).toContainText('Armor')
    await page.getByLabel('Size', { exact: true }).selectOption('wallet')
    await expect(page.getByText(/^Text [\d.]+ pt, (one side|two sides)\.$/)).toBeVisible()
    await page.screenshot({ path: test.info().outputPath('print-wallet-scout.png'), fullPage: true })
  })

  test('more choices: rules text, the Charge line, text size and copies', async ({ page }) => {
    await openPrint(page, 7)
    const fitPt = async () => Number((await page.getByText(/^Text [\d.]+ pt/).innerText()).match(/[\d.]+/)![0])
    const auto = await fitPt()
    await page.getByRole('button', { name: 'More choices' }).click()
    await page.getByLabel('Rules text (effect, limitation and notes)').selectOption('on')
    await expect(preview(page).locator('.ex').first()).toContainText('E: ')
    await page.getByLabel('Rules text (effect, limitation and notes)').selectOption('auto')
    await expect(preview(page).locator('.ex')).toHaveCount(0)
    await page.getByLabel('Charge incantation at the bottom').uncheck()
    await expect(preview(page).locator('.ft')).toHaveCount(0)
    await expect(page.getByText('3 x 5 index card: names, uses, range and incantations.')).toBeVisible()
    await page.getByLabel('Charge incantation at the bottom').check()
    await expect(page.getByText('3 x 5 index card: names, uses, range, incantations and the Charge line.')).toBeVisible()
    await page.getByLabel('Text size', { exact: true }).selectOption('smaller')
    expect(await fitPt()).toBeLessThan(auto)
    await page.getByLabel('Text size', { exact: true }).selectOption('auto')
    await page.getByLabel('Copies on the sheet').selectOption('fill')
    await expect(page.getByText(/ 3 copies on the sheet\.$/)).toBeVisible()
    await page.getByLabel('Size', { exact: true }).selectOption('wallet')
    await expect(page.getByText(/ 8 copies on the sheet\.$/)).toBeVisible()
    await page.screenshot({ path: test.info().outputPath('print-more-choices.png'), fullPage: true })
    await catchPrint(page)
    await page.getByRole('button', { name: 'Print', exact: true }).click()
    await expect.poll(() => page.evaluate(() => (window as any).__printed.length)).toBe(1)
    const printed: string = await page.evaluate(() => (window as any).__printed[0])
    expect(printed.match(/class="place"/g)).toHaveLength(8)
  })

  test('the Print button opens the browser print dialog for the card', async ({ page }) => {
    await openPrint(page, 7)
    await catchPrint(page)
    await page.getByRole('button', { name: 'Print', exact: true }).click()
    await expect.poll(() => page.evaluate(() => (window as any).__printed.length)).toBe(1)
    const printed: string = await page.evaluate(() => (window as any).__printed[0])
    expect(printed).toContain('class="face"')
    expect(printed).toContain('@page { size: 8.5in 11in; margin: 0; }')
    expect(printed).toContain('Cut on the corner marks.')
  })
})
