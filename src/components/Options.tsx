import { useState } from 'react'
import { Container, Form } from 'react-bootstrap'
import { ThemeChoice, UseOptions, setDefaultUseOption, updateOptions, useOptions } from '../options.ts'
import { canShowOverLockScreen } from '../device.ts'

// The Options screen, opened from the header's three-dot menu. Use mode and
// print add their default options here as they are built.

const THEMES: { value: ThemeChoice; label: string }[] = [
  { value: 'phone', label: 'Same as phone' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

const Options = () => {
  const options = useOptions()
  const use = options.general.use
  const [tips, setTips] = useState(localStorage.getItem('enableTips') !== 'false')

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
