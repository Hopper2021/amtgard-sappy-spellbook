import { Capacitor, registerPlugin } from '@capacitor/core'

// Screen, lock screen and vibration for use mode. In the Android app the app's
// own plugin does these (android/app/src/main/java/com/swiftgard/app/
// SwiftgardDevicePlugin.java). On the website the browser's Wake Lock and
// Vibration APIs are used where it has them, and the lock screen is the
// phone's own business.

type SwiftgardDevice = {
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
