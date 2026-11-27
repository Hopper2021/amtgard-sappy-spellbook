import { test, expect } from '@playwright/test'
import { mainText, open, savedList, seedAndOpen, settle, trackErrors } from '../helpers/app'
import { expectedFailure } from '../helpers/known-bugs'
import { choiceGroups, martialButtons, martialEditText, newMartialList, readMartialEdit } from '../helpers/martial'
import { rng } from '../helpers/model'
import { MARTIAL_CLASSES } from '../helpers/rules'

// Random presses on the choices of the martial edit screen. After every press
// the saved list must respect each group's limit, and clearing everything must
// give back the list as first created.
//
// Not checked on purpose: a choice that an archetype overrides stays saved and
// is marked restricted (Artificer replaces an Archer's arrow picks, for
// example). The details page shows "-" for it and the pick comes back if the
// archetype is cleared. The app handles this case on purpose.

const STEPS = Number(process.env.E2E_RANDOM_STEPS || 60)
for (const className of MARTIAL_CLASSES) {
  test.describe(`${className}: random choices`, () => {
    for (const seed of [1, 2]) {
      test(`level 6, Look The Part, seed ${seed}`, async ({ page }, testInfo) => {
        expectedFailure(testInfo)
        const errors = trackErrors(page)
        const fresh = newMartialList(1, className, 6, true)
        await seedAndOpen(page, [fresh], '/editMartialList/1')
        const initialScreen = martialEditText(await readMartialEdit(page))
        const random = rng(seed * 104729 + className.length)
        const problems: string[] = []
        const trace: string[] = []
        const note = (step: number, text: string) => {
          if (!problems.some(p => p.split(' at step ')[0] === text.split(':')[0])) problems.push(`${text.split(':')[0]} at step ${step}:${text.split(':').slice(1).join(':')}`)
        }

        for (let step = 1; step <= STEPS; step++) {
          const items = await readMartialEdit(page)
          const pressable = items.filter(i => (i.kind === 'option' && !i.disabled) || i.kind === 'clear') as any[]
          if (!pressable.length) break
          // Options are pressed four times as often as Clear.
          const options = pressable.filter(i => i.kind === 'option')
          const target = options.length && random.chance(0.8) ? random.pick(options) : random.pick(pressable)
          await martialButtons(page).nth(target.button).evaluate(el => (el as HTMLElement).click())
          await settle(page)
          trace.push(`${String(step).padStart(3)} ${target.kind === 'clear' ? 'Clear' : target.name}`)

          const saved = await savedList(page, 1)
          for (const group of choiceGroups(saved)) {
            const chosen = group.options.filter(o => o.chosen === true).length
            const limit = group.kind === 'pickTwoOfThree' ? 2 : 1
            if (chosen > limit) note(step, `over-limit: ${group.where} has ${chosen} chosen, limit ${limit}`)
            if (chosen > 0 && !group.parentChosen) note(step, `orphan-choice: ${group.where} has a choice under an option that is not chosen`)
          }
          if (errors.length) note(step, `page-error: ${errors[0]}`)
        }

        // The details page must render whatever state the presses left behind.
        await open(page, '/listDetails/1')
        expect((await mainText(page)).includes(`Class: ${className}`), 'details page renders').toBe(true)
        if (errors.length) note(STEPS + 1, `page-error: ${errors[0]}`)

        // Press every Clear until nothing is chosen. The list should be as first created.
        await open(page, '/editMartialList/1')
        for (let guard = 0; guard < 20; guard++) {
          const items = await readMartialEdit(page)
          if (!items.some(i => i.kind === 'option' && i.chosen)) break
          for (const clear of items.filter(i => i.kind === 'clear') as any[]) {
            await martialButtons(page).nth(clear.button).evaluate(el => (el as HTMLElement).click()).catch(() => {})
            await settle(page)
          }
        }
        const cleared = await savedList(page, 1)
        if (martialEditText(await readMartialEdit(page)) !== initialScreen) note(STEPS + 2, 'not-restored-screen: after clearing every choice the edit screen differs from a new list')
        if (JSON.stringify({ levels: cleared.levels, ltp: cleared.lookThePartSpells }) !== JSON.stringify({ levels: fresh.levels, ltp: fresh.lookThePartSpells }))
          note(STEPS + 2, 'not-restored-saved: after clearing every choice the saved list differs from a new list')

        await testInfo.attach('presses', { body: trace.join('\n'), contentType: 'text/plain' })
        expect(problems).toEqual([])
      })
    }
  })
}
