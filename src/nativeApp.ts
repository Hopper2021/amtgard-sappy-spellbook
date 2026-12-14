import { Capacitor, SystemBars, SystemBarsStyle, SystemBarType } from '@capacitor/core'
import { App } from '@capacitor/app'
import { onThemeChange, Theme } from './theme.ts'
import { handleBackButton } from './backButton.ts'
import { keepScreenOn, showOverLockScreen } from './device.ts'
import { payloadFromLink } from './shareLists.ts'

// Use mode hides the blue header, so the status bar sits on the page there.
let statusBarOnPage = false
let restyleBars = () => {}

/** Says whether the page, not the blue header, is under the status bar (use mode). */
export function setStatusBarOnPage(onPage: boolean) {
  statusBarOnPage = onPage
  restyleBars()
}

// Set-up that only the Android app needs. The website never runs it.
export function setUpNativeApp() {
  if (!Capacitor.isNativePlatform()) return

  // The window keeps these flags when the page reloads, so start without them.
  // Use mode turns them on again when it opens.
  keepScreenOn(false)
  showOverLockScreen(false)

  // The system back button goes back one screen. On the first screen there is
  // nothing to go back to, so the app goes to the background, as most Android
  // apps do, and opens again where it was.
  App.addListener('backButton', ({ canGoBack }) => {
    if (handleBackButton()) return
    if (canGoBack) window.history.back()
    else App.minimizeApp()
  })

  // A share link (https://swiftgard.com/s/#...) opens the app when it is
  // installed (the App Link in AndroidManifest.xml). Opened with the app
  // closed, the link takes the place of the first screen; opened while the
  // app is running, it is a new screen, so back returns to where the player was.
  App.getLaunchUrl().then(launch => {
    const payload = launch?.url ? payloadFromLink(launch.url) : null
    if (payload) window.location.replace(`#/share/${payload}`)
  })
  App.addListener('appUrlOpen', ({ url }) => {
    const payload = payloadFromLink(url)
    if (payload) window.location.hash = `#/share/${payload}`
  })

  // The app draws under the status and navigation bars (public/index.html asks
  // for viewport-fit=cover in the app, and src/index.css keeps the content
  // clear of the bars). The status bar then sits on the blue header and needs
  // white icons. The navigation bar sits on the page, so it needs dark icons on
  // the light theme and white ones on the dark theme. On a WebView older than
  // 140, Capacitor keeps the page between the bars instead and the bars show
  // the window background, so they follow the phone's light or dark theme.
  // env(safe-area-inset-top) is the status bar's height only when the page
  // draws under it, so a hidden element that tall tells which case this is,
  // and its size changes when the bars do.
  const probe = document.createElement('div')
  probe.setAttribute('aria-hidden', 'true')
  probe.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:env(safe-area-inset-top,0px);visibility:hidden;pointer-events:none'
  document.body.appendChild(probe)
  let theme: Theme = 'light'
  let lastStyle = ''
  const matchBarsToLayout = () => {
    const underBars = probe.getBoundingClientRect().height > 0
    const style = `${underBars}-${theme}-${statusBarOnPage}`
    if (style === lastStyle) return
    lastStyle = style
    const pageBars = theme === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light
    SystemBars.setStyle({ style: underBars ? (statusBarOnPage ? pageBars : SystemBarsStyle.Dark) : SystemBarsStyle.Default, bar: SystemBarType.StatusBar })
    SystemBars.setStyle({ style: underBars ? pageBars : SystemBarsStyle.Default, bar: SystemBarType.NavigationBar })
  }
  restyleBars = matchBarsToLayout
  new ResizeObserver(matchBarsToLayout).observe(probe)
  onThemeChange(next => {
    theme = next
    matchBarsToLayout()
  })
}
