import fs from 'fs'
import path from 'path'
import type { SavedList } from './model'

const dir = path.resolve(__dirname, '..', 'fixtures')

/** Lists exactly as older builds of the app saved them. See e2e/tools/make-fixtures.js. */
export function loadFixture(name: 'legacy-unversioned' | 'v8.6.4' | 'v8.7' | 'v8.7-migration'): SavedList[] {
  return JSON.parse(fs.readFileSync(path.join(dir, `${name}.json`), 'utf8'))
}

export const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
