import { test, expect } from '@playwright/test'
import { CasterRun, Config, formatViolations } from '../helpers/caster-run'
import { expectedFailure } from '../helpers/known-bugs'
import { CASTER_CLASSES } from '../helpers/rules'

// Random sequences of adds and removes on the caster edit screen. After every
// step the list must still obey the point rules (see RULES in caster-run.ts),
// and after removing everything the list must be back where it started.
// Each sequence is fixed by its seed, so a failure can be replayed exactly
// (e2e/tools/minimize.spec.ts cuts a failing sequence down to its shortest form).

const STEPS = Number(process.env.E2E_RANDOM_STEPS || 60)
const SEEDS = [1, 2]
const label = (c: Config) => `level ${c.maxLevel}${c.lookThePart ? ', Look The Part' : ''}`
const seedFor = (c: Config, seed: number) => seed * 7919 + c.maxLevel * 31 + (c.lookThePart ? 17 : 0) + (c.plainOnly ? 0 : 101)

function sequenceTest(config: Config, seed: number) {
  test(`${label(config)}, seed ${seed}`, async ({ page }, testInfo) => {
    expectedFailure(testInfo)
    const run = new CasterRun(page, config)
    await run.open()
    await run.randomSteps(seedFor(config, seed), STEPS)
    await run.removeEverything()
    const result = await run.result()
    await testInfo.attach('sequence', { body: result.trace.join('\n'), contentType: 'text/plain' })
    await testInfo.attach('actions', { body: JSON.stringify({ config, actions: result.actions }), contentType: 'application/json' })
    expect(formatViolations(result.violations)).toEqual([])
  })
}

for (const className of CASTER_CLASSES) {
  test.describe(`${className}: random sequences, plain spells only`, () => {
    for (const maxLevel of [2, 4, 6]) for (const lookThePart of [false, true]) for (const seed of SEEDS) sequenceTest({ className, maxLevel, lookThePart, plainOnly: true }, seed)
  })

  test.describe(`${className}: random sequences with archetypes and Experienced`, () => {
    const configs: Config[] = [{ className, maxLevel: 1, lookThePart: false }]
    for (const maxLevel of [3, 6]) for (const lookThePart of [false, true]) configs.push({ className, maxLevel, lookThePart })
    for (const config of configs) for (const seed of SEEDS) sequenceTest(config, seed)
  })
}

export { seedFor, STEPS }
