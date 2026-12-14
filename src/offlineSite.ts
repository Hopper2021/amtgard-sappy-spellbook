import { Capacitor } from '@capacitor/core'

// The website works offline, so it opens at an event with no signal, and an
// iPhone can add it to the home screen. build/service-worker.js (written by
// scripts/write-service-worker.js) keeps a copy of the site. It runs only on
// https (and on this computer for tests), never in the Android app, which
// already has its files.
//
// The site opens from the kept copy, so a new build is not used at once. The
// browser fetches the new build in the background; then the site offers a
// reload, and until then the player keeps the version they have.

export const UPDATE_READY = 'swiftgard-update-ready'

let applyUpdate: (() => void) | null = null

/** True once a new build has been fetched and is waiting for a reload. */
export const updateWaiting = () => applyUpdate !== null

/** Reloads into the new build. */
export function reloadIntoNewVersion() {
  applyUpdate?.()
}

export function setUpOfflineSite() {
  if (Capacitor.isNativePlatform() || !('serviceWorker' in navigator)) return
  const local = ['localhost', '127.0.0.1'].includes(window.location.hostname)
  if (window.location.protocol !== 'https:' && !local) return
  if (local && process.env.NODE_ENV !== 'production') return

  let reloading = false
  const offer = (worker: ServiceWorker) => {
    applyUpdate = () => {
      reloading = true
      worker.postMessage('use-new-version')
    }
    window.dispatchEvent(new Event(UPDATE_READY))
  }
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Only a reload the player asked for; the first install also changes the controller.
    if (reloading) window.location.reload()
  })
  navigator.serviceWorker
    .register('/service-worker.js')
    .then(registration => {
      if (registration.waiting && navigator.serviceWorker.controller) offer(registration.waiting)
      registration.addEventListener('updatefound', () => {
        const worker = registration.installing
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) offer(worker)
        })
      })
      // A tab left open for days still looks for new builds when it comes back.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') registration.update().catch(() => {})
      })
    })
    .catch(() => {})
}
