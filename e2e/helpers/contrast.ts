import { Page } from '@playwright/test'

export type LowContrast = { text: string; ratio: number; color: string; background: string }

/**
 * Every piece of visible text on the page whose colour against what is behind
 * it is under minRatio (WCAG contrast, 4.5 for body text, 3 for large text and
 * controls). Text over a gradient or picture is skipped, since one background
 * colour can't be read from it. Used to catch colours a component hard-codes
 * that stop working on the dark theme. root picks the part of the page to
 * check (a dialog is drawn outside #root).
 */
export async function lowContrastText(page: Page, minRatio = 3, root = '#root'): Promise<LowContrast[]> {
  return page.evaluate(({ minRatio, root }) => {
    type RGBA = { r: number; g: number; b: number; a: number }
    const parse = (value: string): RGBA | null => {
      const match = value.match(/rgba?\(([^)]+)\)/)
      if (!match) return null
      const parts = match[1].split(/[\s,/]+/).filter(Boolean).map(Number)
      return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 }
    }
    const over = (top: RGBA, under: RGBA): RGBA => ({
      r: top.r * top.a + under.r * (1 - top.a),
      g: top.g * top.a + under.g * (1 - top.a),
      b: top.b * top.a + under.b * (1 - top.a),
      a: 1,
    })
    const luminance = ({ r, g, b }: RGBA) => {
      const channel = (v: number) => {
        const s = v / 255
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
      }
      return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
    }
    const ratio = (a: RGBA, b: RGBA) => {
      const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
      return (hi + 0.05) / (lo + 0.05)
    }
    // The colour behind an element: its own background and its ancestors', laid
    // over each other down to the first solid one (or the page's).
    const backgroundOf = (element: Element): RGBA | 'picture' => {
      const layers: RGBA[] = []
      for (let el: Element | null = element; el; el = el.parentElement) {
        const style = getComputedStyle(el)
        if (style.backgroundImage && style.backgroundImage !== 'none') return 'picture'
        const colour = parse(style.backgroundColor)
        if (colour && colour.a > 0) {
          layers.push(colour)
          if (colour.a >= 1) break
        }
      }
      let result: RGBA = layers.length && layers[layers.length - 1].a >= 1 ? layers.pop()! : { r: 255, g: 255, b: 255, a: 1 }
      while (layers.length) result = over(layers.pop()!, result)
      return result
    }

    const seen = new Set<Element>()
    const found: { text: string; ratio: number; color: string; background: string }[] = []
    const walker = document.createTreeWalker(document.querySelector(root)!, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = (node.textContent || '').trim()
      const element = node.parentElement
      if (!text || !element || seen.has(element)) continue
      seen.add(element)
      const style = getComputedStyle(element)
      if (style.visibility === 'hidden' || style.display === 'none' || element.getClientRects().length === 0) continue
      if (Number(style.opacity) === 0 || element.closest('[aria-hidden="true"]')) continue
      const background = backgroundOf(element)
      if (background === 'picture') continue
      const colour = parse(style.color)
      if (!colour) continue
      const value = ratio(over(colour, background), background)
      if (value < minRatio) {
        found.push({
          text: text.slice(0, 60),
          ratio: Math.round(value * 100) / 100,
          color: style.color,
          background: `rgb(${Math.round(background.r)}, ${Math.round(background.g)}, ${Math.round(background.b)})`,
        })
      }
    }
    return found
  }, { minRatio, root })
}
