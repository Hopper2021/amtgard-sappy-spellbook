import { Page } from '@playwright/test'
import { CURRENT_AMTGARD_VERSION, MARTIAL_CLASS_SPELL_LISTS } from './rules'
import type { SavedList } from './model'

export type MartialItem =
  | { kind: 'level'; text: string }
  | { kind: 'label'; text: string }
  | { kind: 'clear'; button: number }
  | { kind: 'option'; button: number; name: string; chosen: boolean; disabled: boolean }
  | { kind: 'ability'; button: number; name: string; restricted: boolean; variant: string }

/** A martial list exactly as the create screen saves it. */
export function newMartialList(id: number, className: string, maxLevel: number, lookThePart: boolean, name?: string): SavedList {
  const table = JSON.parse(JSON.stringify(MARTIAL_CLASS_SPELL_LISTS[className]))
  return {
    id,
    version: CURRENT_AMTGARD_VERSION,
    name: name ?? `${className} L${maxLevel}${lookThePart ? ' LTP' : ''}`,
    class: className,
    maxLevel,
    lookThePart,
    lookThePartSpells: table.lookThePartSpells || [],
    levels: table.levels.filter((l: any) => l.level <= maxLevel),
  }
}

/** Buttons of the martial edit screen below the header bar, in screen order. */
export const martialButtons = (page: Page) => page.locator('#root > :not(nav) button')

/**
 * Reads the martial edit screen in screen order: level headers, choice labels,
 * Clear buttons, choice options and fixed abilities. `button` is the index to
 * use with martialButtons(page).nth().
 */
export async function readMartialEdit(page: Page): Promise<MartialItem[]> {
  return page.evaluate(() => {
    const scope = Array.from(document.querySelectorAll('#root > :not(nav)'))
    const buttons = scope.flatMap(el => Array.from(el.querySelectorAll('button')))
    const items: any[] = []
    const walker = document.createTreeWalker(document.getElementById('root')!, NodeFilter.SHOW_ELEMENT)
    let node = walker.currentNode as Element | null
    while (node) {
      const el = node as HTMLElement
      if (!el.closest('nav') && !el.closest('.modal') && !el.closest('.alert')) {
        if (el.tagName === 'BUTTON') {
          const text = (el.textContent || '').replace(/\s+/g, ' ').trim()
          const index = buttons.indexOf(el as HTMLButtonElement)
          const cls = el.className
          if (cls.includes('accordion-button')) items.push({ kind: 'level', text })
          else if (text === 'Clear') items.push({ kind: 'clear', button: index })
          else if (text === 'Done Editing') {
            /* not part of the list */
          } else if (/btn-outline-secondary|btn-primary|btn-secondary/.test(cls))
            items.push({ kind: 'option', button: index, name: text, chosen: cls.includes('btn-primary'), disabled: (el as HTMLButtonElement).disabled })
          else items.push({ kind: 'ability', button: index, name: text, restricted: cls.includes('btn-danger'), variant: (cls.match(/btn-[a-z-]+/) || [''])[0] })
        } else if (el.children.length === 0 && /pick (one|two)|Pick (one|two)/.test(el.textContent || '') && !el.closest('button')) {
          items.push({ kind: 'label', text: (el.textContent || '').replace(/\s+/g, ' ').trim() })
        }
      }
      node = walker.nextNode() as Element | null
    }
    return items
  })
}

export function martialEditText(items: MartialItem[]): string {
  return items
    .map(item => {
      switch (item.kind) {
        case 'level':
          return item.text
        case 'label':
          return `  ${item.text}`
        case 'clear':
          return null
        case 'option':
          return `    (${item.chosen ? 'x' : ' '}) ${item.name}${item.disabled ? ' [disabled]' : ''}`
        case 'ability':
          return `  ${item.name}${item.restricted ? ' [restricted]' : ''}${item.variant === 'btn-success' ? ' [chosen]' : ''}`
      }
    })
    .filter(line => line !== null)
    .join('\n')
}

/** Every group of choices in a saved martial list, flattened, for invariant checks. */
export function choiceGroups(list: SavedList): { where: string; kind: string; options: any[]; parentChosen: boolean }[] {
  const groups: { where: string; kind: string; options: any[]; parentChosen: boolean }[] = []
  const visit = (holder: any, where: string, parentChosen: boolean) => {
    for (const kind of ['pickOne', 'pickOneOfTwo', 'optionalPickOne', 'pickTwoOfThree']) {
      const options = holder?.[kind]
      if (Array.isArray(options)) {
        groups.push({ where: `${where}.${kind}`, kind, options, parentChosen })
        options.forEach((option: any, i: number) => visit(option, `${where}.${kind}[${i}]`, parentChosen && option.chosen === true))
      }
    }
  }
  for (const level of list.levels) (level.spells || []).forEach((group: any, i: number) => visit(group, `L${level.level}[${i}]`, true))
  return groups
}
