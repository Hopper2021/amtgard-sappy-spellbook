import { test } from '@playwright/test'
import fs from 'fs'
import { Action, CasterRun, Config } from '../helpers/caster-run'
import { spellName } from '../helpers/rules'

// Cuts a failing sequence down to the fewest actions that still break one rule.
// Not part of the suite. Run on demand:
//   E2E_MINIMIZE='{"className":"Wizard","maxLevel":2,"lookThePart":false,"plainOnly":true,"seed":15900,"steps":60,"rule":"empty-list-not-restored"}' \
//     npx playwright test -c e2e/tools/minimize.config.ts
// `seed` is the generator seed (seedFor() in invariants-caster.spec.ts), or pass "actions" directly.

const input = process.env.E2E_MINIMIZE ? JSON.parse(process.env.E2E_MINIMIZE) : null

test('minimize a failing sequence', async ({ page }) => {
  test.skip(!input, 'set E2E_MINIMIZE')
  test.setTimeout(30 * 60_000)
  const config: Config = { className: input.className, maxLevel: input.maxLevel, lookThePart: !!input.lookThePart, plainOnly: !!input.plainOnly }
  const rule: string = input.rule
  const needsCleanup = rule === 'empty-list-not-restored'

  const replay = async (actions: Action[]) => {
    const run = new CasterRun(page, config)
    await run.open()
    for (const action of actions) await run.apply(action)
    if (needsCleanup) await run.removeEverything()
    return run
  }
  const fails = async (actions: Action[]) => (await replay(actions)).violations.some(v => v.rule === rule)

  let actions: Action[] = input.actions
  if (!actions) {
    const first = new CasterRun(page, config)
    await first.open()
    await first.randomSteps(input.seed, input.steps ?? 60)
    actions = [...first.actions]
    // Keep only the prefix up to the first violation of the rule, when it happens before cleanup.
    const hit = first.violations.find(v => v.rule === rule)
    if (hit && !needsCleanup) actions = actions.slice(0, hit.step)
  }
  if (!(await fails(actions))) throw new Error(`the sequence does not break "${rule}"`)

  // Delta debugging: drop chunks, then single actions, while the rule still breaks.
  let chunk = Math.ceil(actions.length / 2)
  while (chunk >= 1) {
    let removedAny = false
    for (let start = 0; start < actions.length; ) {
      const candidate = [...actions.slice(0, start), ...actions.slice(start + chunk)]
      if (candidate.length && (await fails(candidate))) {
        actions = candidate
        removedAny = true
      } else start += chunk
    }
    if (chunk === 1 && !removedAny) break
    chunk = chunk === 1 ? 1 : Math.ceil(chunk / 2)
  }

  const final = await replay(actions)
  const lines = [
    `config: ${JSON.stringify(config)}`,
    `rule: ${rule}`,
    `actions (${actions.length}): ${actions.map(a => `${a.do} ${spellName(a.id)}`).join(', ')}`,
    `json: ${JSON.stringify(actions)}`,
    ...final.trace,
    ...final.violations.map(v => `VIOLATION ${v.rule} at step ${v.step}: ${v.detail}`),
  ]
  console.log(lines.join('\n'))
  if (input.out) fs.writeFileSync(input.out, lines.join('\n') + '\n')
})
