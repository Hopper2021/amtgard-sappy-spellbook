import fs from 'fs'
import os from 'os'
import path from 'path'
import { test, expect } from '../helpers/test'
import { appUrl, listRow, open, seedAndOpen } from '../helpers/app'
import { loadFixture } from '../helpers/fixtures'
import { serveFolder } from '../helpers/serve-build'

// The website works offline once visited (src/offlineSite.ts,
// scripts/write-service-worker.js), and offers a reload when a new build is
// out. Other tests block the service worker; these turn it on.

test.use({ serviceWorkers: 'allow' })
const v87 = loadFixture('v8.7')
const controlled = (page: any) => page.evaluate(() => !!navigator.serviceWorker.controller)

test.describe('offline website', () => {
  test('after one visit the website opens with no signal', async ({ page, context }) => {
    await seedAndOpen(page, v87)
    await expect.poll(() => controlled(page), { timeout: 15_000 }).toBe(true)
    await context.setOffline(true)
    await page.reload()
    await expect(listRow(page, 'Wizard L6 LTP')).toBeVisible()
    await open(page, '/listDetails/7')
    await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeVisible()
    await page.goto(appUrl('./s/#zAAAA'))
    await expect(page.getByRole('alert')).toHaveText('This link is not complete. Ask for the link again.')
    await context.setOffline(false)
  })

  test('a new build is fetched in the background and the site offers a reload', async ({ page }) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'swiftgard-build-'))
    fs.cpSync('build', dir, { recursive: true })
    const site = await serveFolder(dir)
    try {
      await page.goto(site.url)
      await expect.poll(() => controlled(page), { timeout: 15_000 }).toBe(true)
      await expect(page.getByText('A new version of Swiftgard is ready.')).toHaveCount(0)
      // A new build: a different worker version.
      const worker = path.join(dir, 'service-worker.js')
      fs.writeFileSync(worker, fs.readFileSync(worker, 'utf8').replace(/const VERSION = "[^"]+"/, 'const VERSION = "next"'))
      await page.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r!.update()))
      await expect(page.getByText('A new version of Swiftgard is ready.')).toBeVisible({ timeout: 15_000 })
      await page.screenshot({ path: test.info().outputPath('update-ready.png') })
      await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Reload' }).click()])
      await expect.poll(() => page.evaluate(() => caches.keys()), { timeout: 15_000 }).toEqual(['swiftgard-next'])
      await expect(page.getByText('A new version of Swiftgard is ready.')).toHaveCount(0)
    } finally {
      site.close()
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })
})
