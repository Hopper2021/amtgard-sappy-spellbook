// Builds saved-list fixtures by driving a served build of the app, so the
// fixtures are exactly what that build wrote to storage.
// Usage: node e2e/tools/make-fixtures.js <baseUrl> <outFile> [label]
// The fixtures in e2e/fixtures were made from these commits:
//   legacy-unversioned.json  fbd0a88 (last commit before lists carried a version)
//   v8.6.4.json              25ed9c0 (last commit whose new lists were V8.6.4)
//   v8.7.json                46f4789 (main when the suite was written)
const { chromium } = require('@playwright/test')
const fs = require('fs')

const [baseUrl, outFile, label = ''] = process.argv.slice(2)
const CLASSES = ['Bard', 'Druid', 'Healer', 'Wizard', 'Anti-Paladin', 'Archer', 'Assassin', 'Barbarian', 'Monk', 'Paladin', 'Scout', 'Warrior']
const CASTERS = ['Bard', 'Druid', 'Healer', 'Wizard']

;(async () => {
  const browser = await chromium.launch({ channel: process.env.E2E_CHANNEL || 'chrome' })
  const page = await (await browser.newContext({ viewport: { width: 412, height: 915 } })).newPage()
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  const settle = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))))
  const lists = () => page.evaluate(() => JSON.parse(localStorage.getItem('allSpellLists') || '[]'))
  await page.goto(baseUrl)
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('enableTips', 'false') })

  const create = async (name, className, level, lookThePart) => {
    await page.goto(baseUrl + '#/createList'); await page.reload()
    await page.getByPlaceholder('My SpellBook').fill(name)
    const toggles = page.locator('.dropdown-toggle')
    await toggles.nth(0).click()
    await page.locator('.dropdown-menu.show .dropdown-item').getByText(className, { exact: true }).click()
    await toggles.nth(1).click()
    await page.locator('.dropdown-menu.show .dropdown-item').getByText(String(level), { exact: true }).click()
    if (lookThePart) await page.locator('input[type=checkbox]').first().check()
    await page.getByRole('button', { name: /^create$/i }).click()
    await settle()
    const all = await lists()
    return all[all.length - 1].id
  }

  const clickEach = async (locator, pick) => {
    // The DOM is re-read after every click because buttons come and go.
    for (let i = 0, clicks = 0; i < await locator.count() && clicks < 400; i++) {
      if (!pick(i)) continue
      await locator.nth(i).evaluate(el => el.click())
      await settle()
      clicks++
    }
  }

  let n = 0
  for (const className of CLASSES) {
    for (const [level, lookThePart] of [[6, true], [3, false]]) {
      n++
      const name = `${label}${className} L${level}${lookThePart ? ' LTP' : ''}`
      const id = await create(name, className, level, lookThePart)
      if (CASTERS.includes(className)) {
        await page.goto(`${baseUrl}#/editList/${id}`); await page.reload()
        // Buy every third spell on the page once, then the first spell of each level again.
        const buttons = page.locator('.accordion-body button')
        await clickEach(buttons, i => i % 3 === n % 3)
        await clickEach(page.locator('.accordion-body').locator('button:first-of-type'), i => i < 6)
      } else {
        await page.goto(`${baseUrl}#/editMartialList/${id}`); await page.reload()
        // Press every choice once. Within a group a later press replaces an earlier one,
        // so pressing forwards and backwards leaves different choices on the two lists.
        const options = page.locator('#root > :not(nav) button.btn-outline-secondary, #root > :not(nav) button.btn-primary').filter({ hasNotText: /^(Clear|Done Editing)$/ })
        const total = await options.count()
        for (let step = 0; step < total; step++) {
          const count = await options.count()
          const i = lookThePart ? step : count - 1 - step
          if (i < 0 || i >= count) break
          await options.nth(i).evaluate(el => el.click())
          await settle()
        }
      }
    }
  }
  // One untouched list of each kind as well.
  await create(`${label}Empty Wizard`, 'Wizard', 6, false)
  await create(`${label}Untouched Monk`, 'Monk', 6, true)

  const saved = await lists()
  fs.writeFileSync(outFile, JSON.stringify(saved, null, 1) + '\n')
  console.log(`${outFile}: ${saved.length} lists, page errors: ${errors.length}`)
  if (errors.length) console.log(errors.slice(0, 5))
  await browser.close()
})()
