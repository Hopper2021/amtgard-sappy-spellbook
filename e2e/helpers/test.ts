import { test as base, expect, _android as android, AndroidDevice, Page } from '@playwright/test'

// Every spec imports `test` from here. On a desktop browser it is Playwright's
// own. With E2E_ANDROID_PACKAGE set, `page` is the WebView of that app on the
// Android device connected over adb, restarted and emptied before each test,
// so the same specs run inside the real app.

const androidPackage = process.env.E2E_ANDROID_PACKAGE
export const ANDROID_ACTIVITY = 'com.swiftgard.app.MainActivity'

/** Starts the app fresh on the device and returns the page inside its WebView. */
export async function launchApp(device: AndroidDevice, pkg = androidPackage!): Promise<Page> {
  await device.shell(`am force-stop ${pkg}`)
  await device.shell(`am start -n ${pkg}/${ANDROID_ACTIVITY}`)
  const webview = await device.webView({ pkg })
  const page = await webview.page()
  await page.waitForLoadState('domcontentloaded')
  return page
}

export const test = base.extend<{ page: Page }, { androidDevice: AndroidDevice | null }>({
  androidDevice: [
    async ({}, use) => {
      if (!androidPackage) return use(null)
      // E2E_ANDROID_SERIAL picks one device when several are connected (adb devices lists them).
      const serial = process.env.E2E_ANDROID_SERIAL
      const devices = await android.devices()
      const device = serial ? devices.find(d => d.serial() === serial) : devices[0]
      if (!device) throw new Error(serial ? `No Android device ${serial} found.` : 'No Android device found. Is it plugged in, with USB debugging allowed for this computer?')
      for (const other of devices) if (other !== device) await other.close()
      device.setDefaultTimeout(30_000)
      await use(device)
      await device.close()
    },
    { scope: 'worker' },
  ],
  ...(androidPackage
    ? {
        page: async ({ androidDevice }, use) => {
          const page = await launchApp(androidDevice!)
          // A desktop test starts with empty storage. Give the device test the same.
          await page.evaluate(() => localStorage.clear())
          await page.reload()
          await use(page)
        },
      }
    : {}),
})

export { expect }
