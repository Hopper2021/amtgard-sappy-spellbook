// Builds saved-list fixtures by driving a served build of the app, so the
// fixtures are exactly what that build wrote to storage.
// Usage: node e2e/tools/make-fixtures.js <baseUrl> <outFile> [label] [--migration]
// The fixtures in e2e/fixtures were made from these commits:
//   legacy-unversioned.json  fbd0a88 (last commit before lists carried a version)
//   v8.6.4.json              25ed9c0 (last commit whose new lists were V8.6.4)
//   v8.7.json                46f4789 (main when the suite was written)
//   v8.7-migration.json      46f4789, with --migration: lists that hit each case
//                            the V8.08 migration handles (src/migrateLists.ts)
const { chromium } = require('@playwright/test')
const fs = require('fs')

const migration = process.argv.includes('--migration')
const [baseUrl, outFile, label = ''] = process.argv.slice(2).filter(a => a !== '--migration')
const CLASSES = ['Bard', 'Druid', 'Healer', 'Wizard', 'Anti-Paladin', 'Archer', 'Assassin', 'Barbarian', 'Monk', 'Paladin', 'Scout', 'Warrior']
const CASTERS = ['Bard', 'Druid', 'Healer', 'Wizard']

// Caster lists for the V8.08 migration: [level, spell, how many], bought in this order.
const MIGRATION_LISTS = [
  { name: 'Wizard Ward Self and limits', className: 'Wizard', level: 6, lookThePart: false, buys: [[4, 'Icy Blast', 6], [4, 'Shatter', 5], [5, 'Ward Self', 2]] },
  { name: 'Wizard Warlock', className: 'Wizard', level: 6, lookThePart: false, buys: [[6, 'Warlock', 1], [1, 'Force Bolt', 3], [3, 'Lightning Bolt', 1], [4, 'Fireball', 1]] },
  { name: 'Healer Necromancer full', className: 'Healer', level: 6, lookThePart: false, buys: [[6, 'Necromancer', 1], [6, 'Stun', 4]] },
  { name: 'Healer Necromancer with room', className: 'Healer', level: 6, lookThePart: true, buys: [[6, 'Necromancer', 1], [6, 'Stun', 4]] },
  { name: 'Healer limits and renames', className: 'Healer', level: 6, lookThePart: false, buys: [[4, 'Blessing Against Harm', 3], [5, 'Blessed Aura', 3], [4, 'Imbue Shield', 1]] },
  { name: 'Druid Avatar of Nature full', className: 'Druid', level: 6, lookThePart: false, buys: [[6, 'Avatar of Nature', 1], [6, 'Imbue Weapon', 4], [1, 'Imbue Armor', 1]] },
]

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

  if (migration) {
    const problems = []
    for (const spec of MIGRATION_LISTS) {
      const id = await create(`${label}${spec.name}`, spec.className, spec.level, spec.lookThePart)
      await page.goto(`${baseUrl}#/editList/${id}`); await page.reload()
      for (const [level, name, times] of spec.buys) {
        // Buttons read "Icy Blast (cost: 1)", and "Icy Blast x1(cost: 1)" once bought. Each level is one accordion item.
        const button = page.locator('.accordion-item').nth(level - 1).locator('.accordion-body button')
          .filter({ hasText: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( x\\d+)? ?\\(cost`) })
        if (await button.count() !== 1) { problems.push(`${spec.name}: no single button for ${name} at level ${level}`); continue }
        for (let k = 0; k < times; k++) {
          await button.evaluate(el => el.click())
          await settle()
        }
      }
      const saved = (await lists()).find(l => l.id === id)
      for (const [level, name, times] of spec.buys) {
        const spellId = await page.evaluate(n => {
          const buttons = [...document.querySelectorAll('.accordion-body button')]
          return buttons.some(b => b.textContent.startsWith(n + ' (cost') || b.textContent.startsWith(n + ' x')) ? n : null
        }, name)
        const held = saved.levels.find(l => l.level === level)?.spells || []
        const total = held.reduce((sum, s) => sum + (s.purchased || 0), 0)
        if (!spellId || total < times) problems.push(`${spec.name}: wanted ${times} ${name} at level ${level}, level holds ${total} purchases`)
      }
    }
    const saved = await lists()
    fs.writeFileSync(outFile, JSON.stringify(saved, null, 1) + '\n')
    console.log(`${outFile}: ${saved.length} lists, page errors: ${errors.length}`)
    if (problems.length) console.log(problems.join('\n'))
    if (errors.length) console.log(errors.slice(0, 5))
    await browser.close()
    return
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
