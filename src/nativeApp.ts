import { Capacitor, SystemBars, SystemBarsStyle, SystemBarType } from '@capacitor/core'
import { App } from '@capacitor/app'

// Set-up that only the Android app needs. The website never runs it.
export function setUpNativeApp() {
  if (!Capacitor.isNativePlatform()) return

  // The system back button goes back one screen. On the first screen there is
  // nothing to go back to, so the app goes to the background, as most Android
  // apps do, and opens again where it was.
  App.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack) window.history.back()
    else App.minimizeApp()
  })

  // The app draws under the status and navigation bars (public/index.html asks
  // for viewport-fit=cover in the app, and src/index.css keeps the content
  // clear of the bars). The status bar then sits on the blue header and needs
  // white icons, and the navigation bar sits on the white page and needs dark
  // ones. On a WebView older than 140, Capacitor keeps the page between the
  // bars instead and the bars show the window background, so they follow the
  // phone's light or dark theme. env(safe-area-inset-top) is the status bar's
  // height only when the page draws under it, so a hidden element that tall
  // tells which case this is, and its size changes when the bars do.
  const probe = document.createElement('div')
  probe.setAttribute('aria-hidden', 'true')
  probe.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:env(safe-area-inset-top,0px);visibility:hidden;pointer-events:none'
  document.body.appendChild(probe)
  let lastUnderBars: boolean | null = null
  const matchBarsToLayout = () => {
    const underBars = probe.getBoundingClientRect().height > 0
    if (underBars === lastUnderBars) return
    lastUnderBars = underBars
    SystemBars.setStyle({ style: underBars ? SystemBarsStyle.Dark : SystemBarsStyle.Default, bar: SystemBarType.StatusBar })
    SystemBars.setStyle({ style: underBars ? SystemBarsStyle.Light : SystemBarsStyle.Default, bar: SystemBarType.NavigationBar })
  }
  new ResizeObserver(matchBarsToLayout).observe(probe)
}
