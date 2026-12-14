import { Page } from '@playwright/test'
import { test, expect } from '../helpers/test'
import { open, seedAndOpen } from '../helpers/app'
import { loadFixture } from '../helpers/fixtures'

// Share links on the phone: Android's own barcode reader reads the QR codes,
// and a share link opens the app on its import screen whether the app was
// closed or already running.

const v87 = loadFixture('v8.7')
const pkg = process.env.E2E_ANDROID_PACKAGE!

/** Draws the Share screen's QR code on a canvas and reads it with the phone's BarcodeDetector. */
async function scan(page: Page) {
  return page.evaluate(async () => {
    const svg = document.querySelector('svg[data-link]') as SVGSVGElement
    const link = svg.dataset.link
    if (!('BarcodeDetector' in window)) return { link, found: null }
    const image = new Image()
    image.src = `data:image/svg+xml;base64,${btoa(new XMLSerializer().serializeToString(svg))}`
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 700
    canvas.getContext('2d')!.drawImage(image, 0, 0, 700, 700)
    const codes = await new (window as any).BarcodeDetector({ formats: ['qr_code'] }).detect(canvas)
    return { link, found: codes.map((code: any) => code.rawValue) }
  })
}

async function linkFor(page: Page, id: number) {
  await open(page, `/shareList/${id}`)
  const qr = page.getByRole('img', { name: /^QR code/ })
  await expect(qr).toBeVisible()
  return (await qr.getAttribute('data-link'))!
}

test.describe('share links in the app', () => {
  test("the phone's barcode reader reads every share QR code", async ({ page }) => {
    await seedAndOpen(page, v87)
    const ids = [1, 7, 11, 15, 17, 21, 25]
    const results = []
    for (const id of ids) {
      await linkFor(page, id)
      results.push(await scan(page))
    }
    test.skip(results[0].found === null, 'This WebView has no BarcodeDetector')
    for (const { link, found } of results) expect(found).toEqual([link])
  })

  test('a share link opens the closed app on the import screen', async ({ page, androidDevice }) => {
    const device = androidDevice!
    await seedAndOpen(page, v87)
    const link = await linkFor(page, 7)
    await page.evaluate(() => localStorage.clear())
    await page.waitForTimeout(500)
    await device.shell(`am force-stop ${pkg}`)
    await device.shell(`am start -W -a android.intent.action.VIEW -d '${link}' ${pkg}`)
    const opened = await (await device.webView({ pkg })).page()
    await expect(opened.getByRole('heading', { name: 'A shared list' })).toBeVisible()
    await opened.getByRole('button', { name: 'Add to my lists' }).click()
    await expect(opened).toHaveURL(/#\/listDetails\/1$/)
    const saved = await opened.evaluate(() => JSON.parse(localStorage.getItem('allSpellLists') || '[]'))
    expect(saved.map((list: any) => list.name)).toEqual(['Wizard L6 LTP'])
  })

  test('a share link opened while the app is running is a new screen, and back returns', async ({ page, androidDevice }) => {
    const device = androidDevice!
    await seedAndOpen(page, v87)
    const link = await linkFor(page, 3)
    await open(page, '/listDetails/5')
    await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeVisible()
    await device.shell(`am start -W -a android.intent.action.VIEW -d '${link}' ${pkg}`)
    await expect(page.getByRole('heading', { name: 'A shared list' })).toBeVisible()
    await expect(page.getByText('You already have this list.')).toBeVisible()
    await device.shell('input keyevent KEYCODE_BACK')
    await expect(page).toHaveURL(/#\/listDetails\/5$/)
  })
})

