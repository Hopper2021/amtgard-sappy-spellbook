import { useState } from 'react'
import { Container, Form } from 'react-bootstrap'
import { ThemeChoice, updateOptions, useOptions } from '../options.ts'

// The Options screen, opened from the header's three-dot menu. Use mode and
// print add their default options here as they are built.

const THEMES: { value: ThemeChoice; label: string }[] = [
  { value: 'phone', label: 'Same as phone' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

const Options = () => {
  const options = useOptions()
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
