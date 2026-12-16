import fs from 'fs'
import path from 'path'
import { AndroidDevice } from '@playwright/test'
import { expect, test } from '../helpers/test'

// "Same as phone" (the default theme) inside the app. Playwright cannot check
// this while it is attached: it tells the WebView to report a light phone.
// So the app is started with Playwright detached and the colour is read from
// the screen itself. Nothing on the phone is switched; the test checks against
// the theme the phone is in now.

const pkg = process.env.E2E_ANDROID_PACKAGE!
const shots = path.resolve(process.env.E2E_REPORT_DIR || 'e2e/reports/pixel-latest', 'screenshots')
const shell = async (device: AndroidDevice, command: string) => (await device.shell(command)).toString()

/** The colour of one point of the screen, from a raw screencap (RGBA after a small header). */
async function screenColour(device: AndroidDevice, x: number, y: number) {
  const raw = await device.shell('screencap')
  const width = raw.readUInt32LE(0)
  const height = raw.readUInt32LE(4)
  const header = raw.length - width * height * 4
  const at = header + (Math.round(y * height) * width + Math.round(x * width)) * 4
  return { r: raw[at], g: raw[at + 1], b: raw[at + 2] }
}

test('with the default theme, the app is dark on a dark phone and light on a light one', async ({ androidDevice }) => {
  const device = androidDevice!
  const night = /mComputedNightMode=true/.test(await shell(device, 'dumpsys uimode'))
  // Fresh storage, so the theme is the default. Only the test build is cleared.
  await shell(device, `pm clear ${pkg}`)
  await shell(device, `am start -n ${pkg}/com.swiftgard.app.MainActivity`)
  // Past the start screen's fade.
  await new Promise(resolve => setTimeout(resolve, 4000))
  fs.mkdirSync(shots, { recursive: true })
  await device.screenshot({ path: path.join(shots, `theme-${night ? 'dark' : 'light'}-phone.png`) })
  // An empty part of the home screen, below the tip and above the + button.
  const { r, g, b } = await screenColour(device, 0.3, 0.7)
  if (night) expect([r, g, b]).toEqual([0x21, 0x25, 0x29])
  else expect([r, g, b]).toEqual([0xff, 0xff, 0xff])
  await shell(device, `am force-stop ${pkg}`)
})
