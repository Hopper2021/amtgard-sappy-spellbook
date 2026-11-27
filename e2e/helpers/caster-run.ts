import { Page } from '@playwright/test'
import { EditView, readEdit, savedList, seedAndOpen, settle, toastText } from './app'
import { canonicalRemaining, emptyCasterList, rng, SavedList, startingPoints } from './model'
import { casterEntries, EXPERIENCED_ID, spellById, spellName, TableEntry } from './rules'

// Drives the caster edit screen through a sequence of adds and removes and
// checks, after every step, rules that must hold for any list no matter how
// it was reached. A sequence is a plain list of actions, so a failing one can
// be replayed and cut down.

export type Config = { className: string; maxLevel: number; lookThePart: boolean; plainOnly?: boolean }
export type Action = { do: 'add'; id: number; target?: number } | { do: 'remove'; id: number }
export type Violation = { rule: string; step: number; detail: string }
export type RunResult = { violations: Violation[]; trace: string[]; actions: Action[]; final: SavedList }

export const RULES: Record<string, string> = {
  'points-below-zero': 'A level shows fewer than 0 points',
  'points-above-start': 'A level shows more points than it started with',
  'over-purchase-limit': 'A spell is held more times than its limit allows',
  'restricted-spell-held': 'The list holds a spell its archetype forbids',
  'screen-differs-from-saved': 'The edit screen and the saved list disagree',
  'points-not-conserved': 'Points spent do not equal the cost of the spells held',
  'overspent': 'The spells held cost more than the list can pay for',
  'points-on-wrong-level': 'Total points are right but they sit on the wrong levels',
  'refused-affordable-spell': 'A spell the list can pay for was refused as unaffordable',
  'accepted-unaffordable-spell': 'A spell the list cannot pay for was accepted',
  'empty-list-not-restored': 'After removing everything, the levels are not back to their starting points',
  'spell-on-wrong-level': 'A spell is saved under a level other than its own',
  'page-error': 'The page raised an error',
}

const describeAction = (a: Action) => (a.do === 'add' ? `add ${spellName(a.id)}${a.target ? ` -> ${spellName(a.target)}` : ''}` : `remove ${spellName(a.id)}`)

async function domClick(page: Page, levelIndex: number, buttonIndex: number) {
  await page.evaluate(
    ([li, bi]) => {
      const button = document.querySelectorAll('.accordion')[li]?.querySelectorAll('.accordion-body button')[bi] as HTMLElement | undefined
      if (!button) throw new Error(`no spell button at level index ${li}, position ${bi}`)
      button.click()
    },
    [levelIndex, buttonIndex],
  )
  await settle(page)
}

async function domSetMode(page: Page, mode: 'Add' | 'Remove') {
  await page.evaluate(m => {
    const heading = (document.querySelector('h6')?.textContent || '').trim()
    if (heading.startsWith(m)) return
    const button = Array.from(document.querySelectorAll('button')).find(b => (b.textContent || '').trim() === m && !b.closest('.accordion')) as HTMLElement
    button.click()
  }, mode)
  await settle(page)
}

async function closeModalIfOpen(page: Page) {
  if (await page.locator('.modal.show').count()) {
    await page.keyboard.press('Escape')
    await page.locator('.modal.show').waitFor({ state: 'detached' }).catch(() => {})
    await settle(page)
  }
}

export class CasterRun {
  readonly entries: TableEntry[]
  readonly start: number[]
  readonly violations: Violation[] = []
  readonly trace: string[] = []
  readonly actions: Action[] = []
  private seen = new Set<string>()
  private step = 0
  private errors: string[] = []
  private last!: { view: EditView; saved: SavedList }

  constructor(private page: Page, readonly config: Config, readonly listId = 1) {
    this.entries = casterEntries(config.className, config.maxLevel)
    this.start = startingPoints(config.maxLevel, config.lookThePart)
    page.on('pageerror', e => this.errors.push(e.message))
  }

  async open() {
    await seedAndOpen(this.page, [emptyCasterList(this.listId, this.config.className, this.config.maxLevel, this.config.lookThePart)], `/editList/${this.listId}`)
    await this.check('start')
  }

  private report(rule: string, detail: string) {
    if (this.seen.has(rule)) return
    this.seen.add(rule)
    this.violations.push({ rule, step: this.step, detail })
  }

  async state(): Promise<{ view: EditView; saved: SavedList }> {
    await domSetMode(this.page, 'Add')
    return { view: await readEdit(this.page), saved: await savedList(this.page, this.listId) }
  }

  /** Cost of what the list holds, per level, at the costs the edit screen shows. */
  private demand(view: EditView, saved: SavedList): number[] {
    const demand = this.start.map(() => 0)
    for (const level of saved.levels) {
      for (const spell of level.spells) {
        const entry = this.entries.find(e => e.id === spell.id)
        if (!entry) continue
        const shown = view.levels[entry.level - 1]?.spells[entry.index]
        demand[entry.level - 1] += spell.purchased * (shown?.cost ?? entry.cost)
      }
    }
    return demand
  }

  async check(label: string) {
    const { view, saved } = await this.state()
    this.last = { view, saved }
    const points: number[] = saved.levels.map((l: any) => l.points)
    this.trace.push(`${String(this.step).padStart(3)} ${label.padEnd(44)} points ${JSON.stringify(points)}`)

    if (this.errors.length) this.report('page-error', this.errors.join(' | '))
    points.forEach((p, i) => {
      if (p < 0) this.report('points-below-zero', `level ${i + 1} has ${p}`)
      if (p > this.start[i]) this.report('points-above-start', `level ${i + 1} has ${p}, starts with ${this.start[i]}`)
    })

    for (const level of saved.levels) {
      for (const spell of level.spells) {
        const entry = this.entries.find(e => e.id === spell.id)
        if (!entry) {
          this.report('spell-on-wrong-level', `${spellName(spell.id)} is not on the ${this.config.className} list up to level ${this.config.maxLevel}`)
          continue
        }
        if (entry.level !== level.level) this.report('spell-on-wrong-level', `${spellName(spell.id)} is level ${entry.level}, saved under level ${level.level}`)
        if (entry.max != null && spell.purchased > entry.max) this.report('over-purchase-limit', `${spellName(spell.id)} x${spell.purchased}, limit ${entry.max}`)
        const shown = view.levels[entry.level - 1]?.spells[entry.index]
        if (shown?.restricted) this.report('restricted-spell-held', `${spellName(spell.id)} is held and shown as restricted`)
        if (shown && shown.purchased !== spell.purchased) this.report('screen-differs-from-saved', `${spellName(spell.id)}: screen x${shown.purchased}, saved x${spell.purchased}`)
      }
    }
    view.levels.forEach((level, i) => {
      const available = points.slice(i).reduce((a, b) => a + b, 0)
      if (level.points !== points[i] || level.available !== available)
        this.report('screen-differs-from-saved', `level ${i + 1} header shows (${level.points}) available ${level.available}, saved points give (${points[i]}) available ${available}`)
    })

    const demand = this.demand(view, saved)
    const spent = this.start.reduce((a, b) => a + b, 0) - points.reduce((a, b) => a + b, 0)
    const cost = demand.reduce((a, b) => a + b, 0)
    const model = canonicalRemaining(this.start, demand)
    if (spent !== cost) this.report('points-not-conserved', `points spent ${spent}, cost of spells held ${cost} (per level ${JSON.stringify(demand)}), points ${JSON.stringify(points)}`)
    if (!model.feasible) this.report('overspent', `spells cost ${JSON.stringify(demand)} per level, ${model.shortfall} more than levels ${JSON.stringify(this.start)} can pay`)
    else if (spent === cost && JSON.stringify(model.remaining) !== JSON.stringify(points))
      this.report('points-on-wrong-level', `points ${JSON.stringify(points)}, expected ${JSON.stringify(model.remaining)} for spells costing ${JSON.stringify(demand)} per level`)
    return { view, saved, demand, points }
  }

  async apply(action: Action) {
    this.step++
    this.actions.push(action)
    const before = this.last
    const entry = this.entries.find(e => e.id === action.id)
    if (!entry) return
    const held = (list: SavedList, id: number) => list.levels.flatMap((l: any) => l.spells).find((s: any) => s.id === id)?.purchased ?? 0

    if (action.do === 'add') {
      const shown = before.view.levels[entry.level - 1].spells[entry.index]
      const demandBefore = this.demand(before.view, before.saved)
      await domClick(this.page, entry.level - 1, entry.index)
      let note = ''
      if (action.id === EXPERIENCED_ID) {
        const modal = this.page.locator('.modal.show')
        if (await modal.count()) {
          const names = await modal.locator('button.btn-primary').allInnerTexts()
          const want = action.target ? spellName(action.target) : ''
          const at = names.findIndex(n => n.trim().startsWith(`${want} (`))
          if (at >= 0) {
            await modal.locator('button.btn-primary').nth(at).evaluate(el => (el as HTMLElement).click())
            await settle(this.page)
          } else note = ' (target not offered)'
          await closeModalIfOpen(this.page)
        }
      }
      const toast = await toastText(this.page)
      const after = await this.check(describeAction(action) + note)
      const bought = held(after.saved, action.id) > held(before.saved, action.id)
      // Was a refusal or an acceptance right? Judged by the model on the state before the click.
      const atLimit = entry.max != null && held(before.saved, action.id) >= entry.max
      if (!shown.restricted && !atLimit && action.id !== EXPERIENCED_ID) {
        const wanted = [...demandBefore]
        wanted[entry.level - 1] += shown.cost ?? entry.cost
        const affordable = canonicalRemaining(this.start, wanted).feasible
        const consistentBefore = canonicalRemaining(this.start, demandBefore).feasible
        // An archetype that raises prices can be refused although its own cost is affordable.
        // The app says so in its message, and that refusal is correct.
        const repriceRefusal = spellById(action.id).type === 'Archetype' && toast.includes('raises the cost of')
        if (consistentBefore && affordable && !bought && !repriceRefusal) this.report('refused-affordable-spell', `${spellName(action.id)} (level ${entry.level}, cost ${shown.cost}) was refused with points ${JSON.stringify(before.saved.levels.map((l: any) => l.points))} and spells costing ${JSON.stringify(demandBefore)} per level`)
        if (!affordable && bought) this.report('accepted-unaffordable-spell', `${spellName(action.id)} (level ${entry.level}, cost ${shown.cost}) was accepted with spells already costing ${JSON.stringify(demandBefore)} per level`)
      }
    } else {
      const level = before.saved.levels[entry.level - 1]
      const index = level ? level.spells.findIndex((s: any) => s.id === action.id) : -1
      if (index < 0) {
        this.trace.push(`${String(this.step).padStart(3)} ${describeAction(action)} (not held, skipped)`)
        return
      }
      await domSetMode(this.page, 'Remove')
      await domClick(this.page, entry.level - 1, index)
      await this.check(describeAction(action))
    }
  }

  /**
   * Random adds and removes, replayable from the seed. With `plainOnly` the
   * sequence leaves out archetypes and Experienced, so only plain purchases
   * and removals are in play.
   */
  async randomSteps(seed: number, steps: number, addChance = 0.62) {
    const random = rng(seed)
    const pool = this.config.plainOnly ? this.entries.filter(e => spellById(e.id).type !== 'Archetype' && e.id !== EXPERIENCED_ID) : this.entries
    for (let i = 0; i < steps; i++) {
      const { saved } = this.last
      const heldIds: number[] = saved.levels.flatMap((l: any) => l.spells.map((s: any) => s.id))
      if (heldIds.length === 0 || random.chance(addChance)) {
        const entry = random.pick(pool)
        if (entry.id === EXPERIENCED_ID) {
          // Offer Experienced a target the way the modal would: a held verbal of level 4 or lower.
          const candidates = heldIds.filter(id => spellById(id).type === 'Verbal' && (this.entries.find(e => e.id === id)?.level ?? 9) <= 4)
          await this.apply({ do: 'add', id: entry.id, target: candidates.length ? random.pick(candidates) : undefined })
        } else await this.apply({ do: 'add', id: entry.id })
      } else await this.apply({ do: 'remove', id: random.pick(heldIds) })
    }
  }

  /** Removes everything, one click at a time, and checks the list is back to its starting points. */
  async removeEverything() {
    for (let guard = 0; guard < 400; guard++) {
      const { saved } = this.last
      const first = saved.levels.flatMap((l: any) => l.spells)[0]
      if (!first) break
      await this.apply({ do: 'remove', id: first.id })
    }
    const { saved } = this.last
    const points = saved.levels.map((l: any) => l.points)
    const left = saved.levels.flatMap((l: any) => l.spells.map((s: any) => spellName(s.id)))
    this.step++
    if (left.length || JSON.stringify(points) !== JSON.stringify(this.start))
      this.report('empty-list-not-restored', `after removing everything: points ${JSON.stringify(points)}, expected ${JSON.stringify(this.start)}${left.length ? `, still held: ${left.join(', ')}` : ''}`)
  }

  async result(): Promise<RunResult> {
    return { violations: this.violations, trace: this.trace, actions: this.actions, final: await savedList(this.page, this.listId) }
  }
}

export const formatViolations = (violations: Violation[]) => violations.map(v => `${v.rule} at step ${v.step}: ${v.detail}`)
