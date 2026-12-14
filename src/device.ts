import { Capacitor, registerPlugin } from '@capacitor/core'

// Screen, lock screen and vibration for use mode. In the Android app the app's
// own plugin does these (android/app/src/main/java/com/swiftgard/app/
// SwiftgardDevicePlugin.java). On the website the browser's Wake Lock and
// Vibration APIs are used where it has them, and the lock screen is the
// phone's own business.

type SwiftgardDevice = {
  print(options: { html: string; name: string; media: string }): Promise<void>
  share(options: { text: string; title: string; subject?: string }): Promise<void>
  saveFile(options: { name: string; text: string }): Promise<{ saved: boolean }>
  keepScreenOn(options: { on: boolean }): Promise<void>
  showOverLockScreen(options: { on: boolean }): Promise<void>
  vibrate(options: { ms: number }): Promise<void>
}

const native = Capacitor.isNativePlatform()
const plugin = native ? registerPlugin<SwiftgardDevice>('SwiftgardDevice') : null

type WakeLock = { release: () => Promise<void>; released?: boolean }

let wanted = false
let lock: WakeLock | null = null

async function requestLock() {
  const wakeLock = (navigator as any).wakeLock
  if (!wanted || !wakeLock || document.visibilityState !== 'visible') return
  if (lock && !lock.released) return
  try {
    lock = await wakeLock.request('screen')
  } catch {
    lock = null
  }
}

function onVisible() {
  if (document.visibilityState === 'visible') requestLock()
}

/** Keeps the screen on while use mode is open. The power button still turns it off. */
export function keepScreenOn(on: boolean) {
  if (plugin) {
    plugin.keepScreenOn({ on }).catch(() => {})
    return
  }
  wanted = on
  if (on) {
    document.addEventListener('visibilitychange', onVisible)
    requestLock()
  } else {
    document.removeEventListener('visibilitychange', onVisible)
    lock?.release().catch(() => {})
    lock = null
  }
}

/** In the app, shows use mode over the lock screen, so the power button brings it straight back. */
export function showOverLockScreen(on: boolean) {
  plugin?.showOverLockScreen({ on }).catch(() => {})
}

/** True in the Android app, where use mode can show over the lock screen. */
export const canShowOverLockScreen = native

/** True in the Android app, where printing goes through Android's print dialog. */
export const printsNatively = native

/**
 * Opens Android's print dialog for a finished document, with the paper
 * chosen (letter, a4, wallet, 3x5 or 4x6). Android WebView has no
 * window.print(), so the app's plugin prints from a WebView of its own.
 */
export function printNatively(html: string, name: string, media: string): Promise<void> {
  if (!plugin) return Promise.reject(new Error('Printing through the app needs the Android app'))
  return plugin.print({ html, name, media })
}

/**
 * Opens a share sheet for a link: Android's own in the app, the browser's
 * where it has one. Returns false where there is none (most desktop browsers).
 */
export async function shareText(text: string, title: string, subject?: string): Promise<boolean> {
  if (plugin) {
    await plugin.share({ text, title, subject })
    return true
  }
  if (typeof navigator.share !== 'function') return false
  try {
    await navigator.share({ title: subject, url: text })
  } catch {
    // Closing the share sheet is not an error.
  }
  return true
}

/** True where shareText has a share sheet to open. */
export const canShareText = () => !!plugin || typeof navigator.share === 'function'

/**
 * Saves text as a file. In the app the player picks where with Android's file
 * picker; on the website the browser downloads it. Returns false if the
 * picker was closed.
 */
export async function saveTextFile(name: string, text: string): Promise<boolean> {
  if (plugin) return (await plugin.saveFile({ name, text })).saved
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return true
}

/** A short buzz. Only Refresh, Respawn and New game use it. */
export function buzz(ms = 40) {
  if (plugin) {
    plugin.vibrate({ ms }).catch(() => {})
    return
  }
  try {
    navigator.vibrate?.(ms)
  } catch {
    // No vibration on this device.
  }
}
