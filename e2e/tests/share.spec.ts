import { Page } from '@playwright/test'
import { test, expect } from '../helpers/test'
import { appUrl, open, savedLists, seedAndOpen, trackErrors } from '../helpers/app'
import { loadFixture } from '../helpers/fixtures'
import { emptyCasterList } from '../helpers/model'
import { CURRENT_AMTGARD_VERSION } from '../helpers/rules'

// Moving lists (src/shareLists.ts): a share link and QR code for one list, and
// saving or loading every list as a file. The link carries the list after the
// #, so these tests make a link on one "phone" (a fresh storage) and open it
// on another.

const v87 = loadFixture('v8.7')
const withoutId = ({ id: _id, ...rest }: any) => rest

/** Opens a list's Share screen and returns the link it shows. */
async function linkFor(page: Page, id: number): Promise<string> {
  await open(page, `/listDetails/${id}`)
  await page.getByRole('button', { name: 'Share', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Share' })).toBeVisible()
  const qr = page.getByRole('img', { name: /^QR code with the link to / })
  await expect(qr).toBeVisible()
  return (await qr.getAttribute('data-link'))!
}

/** The route inside the website that a share link's page sends the browser to. */
const routeFor = (link: string) => `/share/${link.split('#')[1]}`

test.describe('share a list', () => {
  test('the Share screen shows a QR code and a link that holds the list', async ({ page, context }) => {
    const errors = trackErrors(page)
    await seedAndOpen(page, v87)
    const link = await linkFor(page, 7)
    expect(link).toMatch(/^https:\/\/swiftgard\.com\/s\/#z[A-Za-z0-9_-]+$/)
    expect(link.length).toBeLessThan(800)
    await expect(page.getByText('The list is inside the link itself. Nothing is uploaded.')).toBeVisible()
    // The QR code is black on white with a quiet zone, whatever the theme.
    const box = await page.getByRole('img', { name: /^QR code/ }).boundingBox()
    expect(box!.width).toBeGreaterThan(250)
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await page.getByRole('button', { name: 'Copy link' }).click()
    await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link)
    await page.screenshot({ path: test.info().outputPath('share.png'), fullPage: true })
    expect(errors).toEqual([])
  })

  test('opening the link on another phone shows the list and adds it with a new id', async ({ page }) => {
    await seedAndOpen(page, v87)
    const original = (await savedLists(page)).find(l => l.id === 7)!
    const link = await linkFor(page, 7)
    await seedAndOpen(page, [emptyCasterList(7, 'Bard', 2, false, 'Someone else')], routeFor(link))
    await expect(page.getByRole('heading', { name: 'A shared list' })).toBeVisible()
    await expect(page.getByText(original.name, { exact: true })).toBeVisible()
    await expect(page.getByText(`${original.class}, level ${original.maxLevel}, Look The Part`)).toBeVisible()
    await page.getByRole('button', { name: 'Add to my lists' }).click()
    await expect(page).toHaveURL(/#\/listDetails\/8$/)
    const lists = await savedLists(page)
    expect(lists.map(l => l.id)).toEqual([7, 8])
    expect(withoutId(lists[1])).toEqual(withoutId(original))
    // Opening the same link again finds it.
    await open(page, routeFor(link))
    await expect(page.getByText('You already have this list.')).toBeVisible()
    await page.getByRole('button', { name: 'Open it' }).click()
    await expect(page).toHaveURL(/#\/listDetails\/8$/)
  })

  test('the link page on swiftgard.com sends the browser to the import screen', async ({ page }) => {
    await seedAndOpen(page, v87)
    const link = await linkFor(page, 3)
    await seedAndOpen(page, [])
    await page.goto(appUrl(`./s/#${link.split('#')[1]}`))
    await expect(page.getByRole('heading', { name: 'A shared list' })).toBeVisible()
    expect(new URL(page.url()).hash).toBe(`#${routeFor(link)}`)
    await page.getByRole('button', { name: 'Add to my lists' }).click()
    await expect(page).toHaveURL(/#\/listDetails\/1$/)
  })

  test('a list made for an older rulebook is brought up to date when added', async ({ page }) => {
    const old = { ...emptyCasterList(1, 'Healer', 3, false, 'Old healer'), version: 'V8.7' }
    const payload = await page.evaluate(async list => {
      const bytes = new TextEncoder().encode(JSON.stringify(list))
      const out = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'))
      const packed = new Uint8Array(await new Response(out).arrayBuffer())
      return 'z' + btoa(String.fromCharCode(...packed)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    }, withoutId(old))
    await seedAndOpen(page, [], `/share/${payload}`)
    await expect(page.getByText(`It was made for Amtgard V8.7. Adding it brings it up to ${CURRENT_AMTGARD_VERSION}.`)).toBeVisible()
    await page.getByRole('button', { name: 'Add to my lists' }).click()
    const [added] = await savedLists(page)
    expect(added.version).toBe(CURRENT_AMTGARD_VERSION)
    expect(added.name).toBe('Old healer')
  })

  test('a broken link, or one from a newer version, says so and adds nothing', async ({ page }) => {
    await seedAndOpen(page, [], '/share/zAAAA')
    await expect(page.getByRole('alert')).toHaveText('This link is not complete. Ask for the link again.')
    const newer = Buffer.from(JSON.stringify({ ...withoutId(emptyCasterList(1, 'Druid', 2, false)), version: 'V9.1' })).toString('base64url')
    await open(page, `/share/j${newer}`)
    await expect(page.getByRole('alert')).toHaveText('This list was made with a newer version of Swiftgard. Update Swiftgard, then open the link again.')
    await page.getByRole('button', { name: 'Go to my lists' }).click()
    expect(await savedLists(page)).toEqual([])
  })
})

test.describe('list files', () => {
  test('saving every list to a file and loading it on another phone', async ({ page }) => {
    await seedAndOpen(page, v87, '/options')
    const before = await savedLists(page)
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Save lists to a file' }).click()
    const file = await download
    expect(file.suggestedFilename()).toMatch(/^swiftgard-lists-\d{4}-\d{2}-\d{2}\.json$/)
    const text = await (await file.createReadStream()).toArray().then(chunks => Buffer.concat(chunks).toString('utf8'))
    const saved = JSON.parse(text)
    expect(saved.kind).toBe('swiftgard-lists')
    expect(saved.lists).toEqual(before)
    await expect(page.getByRole('status')).toHaveText(`Saved to your downloads as ${file.suggestedFilename()}.`)

    // Another phone with one list of its own.
    await seedAndOpen(page, [emptyCasterList(1, 'Bard', 2, false, 'Mine')], '/options')
    await page.getByLabel('List file').setInputFiles({ name: 'lists.json', mimeType: 'application/json', buffer: Buffer.from(text) })
    await expect(page.getByRole('status')).toHaveText(`Added ${before.length} lists.`)
    const after = await savedLists(page)
    expect(after.length).toBe(before.length + 1)
    expect(new Set(after.map(l => l.id)).size).toBe(after.length)
    expect(after.slice(1).map(withoutId)).toEqual(before.map(withoutId))

    // Loading it again adds nothing.
    await page.getByLabel('List file').setInputFiles({ name: 'lists.json', mimeType: 'application/json', buffer: Buffer.from(text) })
    await expect(page.getByRole('status')).toHaveText(`No lists were added. ${before.length} were already here.`)
  })

  test('a file with no lists in it says so', async ({ page }) => {
    await seedAndOpen(page, [], '/options')
    await expect(page.getByRole('button', { name: 'Save lists to a file' })).toBeDisabled()
    await page.getByLabel('List file').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') })
    await expect(page.getByRole('status')).toHaveText('This file has no Swiftgard lists in it.')
    expect(await savedLists(page)).toEqual([])
  })
})

test.describe('app links', () => {
  // public/.well-known/assetlinks.json lets the Play app open share links
  // without asking. The fingerprint is the app signing key's, from Play
  // Console (App integrity, App signing), not the upload key's.
  test('the website names the Play app as the one that opens share links', async ({ request }) => {
    const response = await request.get('/.well-known/assetlinks.json')
    expect(response.status()).toBe(200)
    const statements = await response.json()
    expect(statements).toHaveLength(1)
    expect(statements[0].relation).toEqual(['delegate_permission/common.handle_all_urls'])
    expect(statements[0].target.namespace).toBe('android_app')
    expect(statements[0].target.package_name).toBe('com.swiftgard.app')
    expect(statements[0].target.sha256_cert_fingerprints).toEqual([expect.stringMatching(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/)])
  })
})
