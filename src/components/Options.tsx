import { ChangeEvent, useRef, useState } from 'react'
import { Alert, Button, Container, Form } from 'react-bootstrap'
import { ThemeChoice, UseOptions, setDefaultUseOption, updateOptions, useOptions } from '../options.ts'
import { canShowOverLockScreen, saveTextFile, printsNatively } from '../device.ts'
import { FileLoad, listFileName, listFileText, loadListFile } from '../shareLists.ts'

// The Options screen, opened from the header's three-dot menu. Use mode and
// print add their default options here as they are built.

const THEMES: { value: ThemeChoice; label: string }[] = [
  { value: 'phone', label: 'Same as phone' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many.replace('#', String(n)))

/** What happened when a list file was loaded, in one or a few sentences. */
export function loadMessage(result: FileLoad): string {
  const parts: string[] = []
  parts.push(result.added === 0 ? 'No lists were added.' : plural(result.added, 'Added 1 list.', 'Added # lists.'))
  if (result.already) parts.push(plural(result.already, '1 was already here.', '# were already here.'))
  if (result.newer) parts.push(plural(result.newer, '1 was made with a newer version of Swiftgard and was not added.', '# were made with a newer version of Swiftgard and were not added.'))
  if (result.broken) parts.push(plural(result.broken, '1 could not be read.', '# could not be read.'))
  return parts.join(' ')
}

const Options = () => {
  const options = useOptions()
  const use = options.general.use
  const [tips, setTips] = useState(localStorage.getItem('enableTips') !== 'false')
  const fileInput = useRef<HTMLInputElement>(null)
  const [fileMessage, setFileMessage] = useState<{ text: string; ok: boolean } | null>(null)

  const listCount = (() => {
    try {
      const lists = JSON.parse(localStorage.getItem('allSpellLists') || '[]')
      return Array.isArray(lists) ? lists.length : 0
    } catch {
      return 0
    }
  })()

  const saveLists = async () => {
    setFileMessage(null)
    const name = listFileName()
    try {
      if (await saveTextFile(name, listFileText())) {
        setFileMessage({ ok: true, text: printsNatively ? `Saved ${name}.` : `Saved to your downloads as ${name}.` })
      }
    } catch {
      setFileMessage({ ok: false, text: 'The file could not be saved. Try again, or pick another place for it.' })
    }
  }

  const loadLists = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const result = loadListFile(await file.text())
    setFileMessage(result ? { ok: result.added > 0, text: loadMessage(result) } : { ok: false, text: 'This file has no Swiftgard lists in it.' })
  }

  const chooseTheme = (theme: ThemeChoice) =>
    updateOptions(current => ({ ...current, general: { ...current.general, theme } }))

  const changeTips = (on: boolean) => {
    localStorage.setItem('enableTips', on ? 'true' : 'false')
    setTips(on)
  }

  return (
    <Container className="p-3 pb-5" style={{ maxWidth: 640 }}>
      <h4 className="mb-3">Options</h4>

      <Form.Group className="mb-4" role="radiogroup" aria-labelledby="themeHeading">
        <h6 id="themeHeading">Theme</h6>
        {THEMES.map(theme => (
          <Form.Check
            key={theme.value}
            type="radio"
            name="theme"
            id={`theme-${theme.value}`}
            label={theme.label}
            checked={options.general.theme === theme.value}
            onChange={() => chooseTheme(theme.value)}
          />
        ))}
      </Form.Group>

      <Form.Group className="mb-4">
        <h6>Use mode</h6>
        <p className="text-body-secondary small mb-2">For every list. A list can change these for itself with the gear button in use mode.</p>
        <Form.Label htmlFor="useIncantation" className="mb-1">
          Incantation in each row
        </Form.Label>
        <Form.Select
          id="useIncantation"
          className="mb-2"
          value={use.incantation}
          onChange={event => setDefaultUseOption('incantation', event.target.value as UseOptions['incantation'])}
        >
          <option value="cue">First words</option>
          <option value="full">In full</option>
          <option value="off">Off</option>
        </Form.Select>
        <Form.Label htmlFor="useOrder" className="mb-1">
          Order
        </Form.Label>
        <Form.Select
          id="useOrder"
          className="mb-2"
          value={use.order}
          onChange={event => setDefaultUseOption('order', event.target.value as UseOptions['order'])}
        >
          <option value="level">By level</option>
          <option value="az">A to Z</option>
        </Form.Select>
        <Form.Check
          type="switch"
          id="useFacts"
          label="Range, strip and Charge line"
          checked={use.facts}
          onChange={event => setDefaultUseOption('facts', event.target.checked)}
        />
        <Form.Check
          type="switch"
          id="useRules"
          label="Rules when a spell is opened"
          checked={use.rules}
          onChange={event => setDefaultUseOption('rules', event.target.checked)}
        />
        {canShowOverLockScreen && (
          <>
            <Form.Check
              type="switch"
              id="overLockScreen"
              label="Show over the lock screen"
              checked={options.general.overLockScreen}
              onChange={event => {
                const overLockScreen = event.target.checked
                updateOptions(current => ({ ...current, general: { ...current.general, overLockScreen } }))
              }}
            />
            <p className="text-body-secondary small mb-0">
              In use mode the screen stays on. The power button turns it off, and pressing it again shows use mode without unlocking the phone.
            </p>
          </>
        )}
      </Form.Group>

      <Form.Group className="mb-4">
        <h6>Your lists</h6>
        <p className="text-body-secondary small mb-2">
          Save every list to a file to keep a copy, or to move them to another phone or browser. Loading a file adds its lists and keeps the ones
          you have. To send one list to someone, use Share on the list.
        </p>
        <div className="d-flex gap-2 flex-wrap">
          <Button variant="outline-primary" disabled={listCount === 0} onClick={saveLists}>
            Save lists to a file
          </Button>
          <Button variant="outline-primary" onClick={() => fileInput.current?.click()}>
            Load lists from a file
          </Button>
          <input ref={fileInput} type="file" hidden aria-label="List file" onChange={loadLists} />
        </div>
        {fileMessage && (
          <Alert variant={fileMessage.ok ? 'success' : 'warning'} className="mt-2 mb-0 py-2" role="status">
            {fileMessage.text}
          </Alert>
        )}
      </Form.Group>

      <Form.Group className="mb-4">
        <h6>Tips</h6>
        <Form.Check
          type="switch"
          id="showTips"
          label="Show tips"
          checked={tips}
          onChange={event => changeTips(event.target.checked)}
        />
      </Form.Group>
    </Container>
  )
}

export default Options
