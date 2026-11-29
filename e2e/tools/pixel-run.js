#!/usr/bin/env node
// Builds the app as a test build, installs it on the Android phone connected
// over USB, and runs the device tests inside it.
//
//   node e2e/tools/pixel-run.js [label] [--skip-build] [--check]
//
// label         names the report folder: e2e/reports/pixel-<label> (default "latest")
// --skip-build  reuse the test build that is already installed on the phone
// --check       only report on the tools and the phone, then stop
//
// The test build is installed as com.swiftgard.app.e2e, next to the Play Store
// app. The Play Store app and its saved lists are never touched.
//
// The web part is built the way the Play Store release is: with IS_APK set to
// true in src/appConstants.js (release commit 24a4e2a differs from main in that
// line only). The file is put back as soon as the web build ends.
// Everything printed here is also written to run.log in the report folder.

const { spawn, spawnSync } = require('child_process')
const fs = require('fs')
const os = require('os')
const path = require('path')

const args = process.argv.slice(2)
const label = args.find(a => !a.startsWith('--')) || 'latest'
const skipBuild = args.includes('--skip-build')
const checkOnly = args.includes('--check')

const isWindows = process.platform === 'win32'
const repo = path.resolve(__dirname, '..', '..')
const reportDir = `e2e/reports/pixel-${label}`
const outDir = path.join(repo, reportDir)
const SUFFIX = '.e2e'
const PACKAGE = `com.swiftgard.app${SUFFIX}`
const APK = path.join(repo, 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk')
const CONSTANTS = path.join(repo, 'src', 'appConstants.js')
const AS_WEBSITE = 'export const IS_APK = false'
const AS_APP = 'export const IS_APK = true'
// Set while src/appConstants.js holds the app setting, so that it is put back
// however this script ends.
let restoreConstants = () => {}
process.on('exit', () => restoreConstants())
process.on('SIGINT', () => process.exit(130))

fs.mkdirSync(outDir, { recursive: true })
const logFile = path.join(outDir, 'run.log')
fs.writeFileSync(logFile, '')
const log = text => {
  process.stdout.write(text)
  fs.appendFileSync(logFile, text)
}
const environment = { label, startedAt: new Date().toISOString(), platform: `${process.platform} ${os.release()}`, node: process.version }
const saveEnvironment = () => fs.writeFileSync(path.join(outDir, 'environment.json'), JSON.stringify(environment, null, 1) + '\n')

const quote = value => `"${value}"`
const capture = (command, extraEnv = {}) => {
  const result = spawnSync(command, { shell: true, encoding: 'utf8', cwd: repo, env: { ...process.env, ...extraEnv } })
  return { ok: result.status === 0, out: `${result.stdout || ''}${result.stderr || ''}`.trim() }
}
const run = (title, command, options = {}) =>
  new Promise(resolve => {
    log(`\n=== ${title}\n> ${command}\n`)
    const started = Date.now()
    const child = spawn(command, { shell: true, cwd: options.cwd || repo, env: { ...process.env, ...(options.env || {}) } })
    child.stdout.on('data', data => log(data.toString()))
    child.stderr.on('data', data => log(data.toString()))
    child.on('error', error => {
      log(`could not start: ${error.message}\n`)
      resolve(1)
    })
    child.on('close', code => {
      log(`--- ${title}: ${code === 0 ? 'ok' : `exit code ${code}`} (${Math.round((Date.now() - started) / 1000)} s)\n`)
      resolve(code === null ? 1 : code)
    })
  })
const stop = message => {
  log(`\nSTOPPED: ${message}\nReport folder: ${reportDir}\n`)
  environment.stopped = message
  saveEnvironment()
  process.exit(1)
}

function findAdb() {
  const exe = isWindows ? 'adb.exe' : 'adb'
  const onPath = capture(isWindows ? 'where adb' : 'which adb')
  if (onPath.ok && onPath.out) return onPath.out.split(/\r?\n/)[0].trim()
  const sdkDirs = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk'),
    path.join(os.homedir(), 'Android', 'Sdk'),
    path.join(os.homedir(), 'Library', 'Android', 'sdk'),
  ].filter(Boolean)
  return sdkDirs.map(dir => path.join(dir, 'platform-tools', exe)).find(file => fs.existsSync(file)) || null
}

function findJavaHome() {
  const version = capture('java -version')
  const major = Number((version.out.match(/version "(\d+)/) || [])[1] || 0)
  const lines = version.out.split(/\r?\n/)
  environment.java = version.ok ? lines.find(line => /version/.test(line)) || lines[0] : 'java is not on the PATH'
  if (process.env.JAVA_HOME) return { home: process.env.JAVA_HOME, why: 'JAVA_HOME is set' }
  if (major >= 17) return { home: null, why: `java ${major} on the PATH` }
  // Android Studio ships the JDK that Gradle builds are tested with.
  const bundled = [
    process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'Android', 'Android Studio', 'jbr'),
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs', 'Android Studio', 'jbr'),
    '/Applications/Android Studio.app/Contents/jbr/Contents/Home',
  ].filter(Boolean)
  const found = bundled.find(dir => fs.existsSync(dir))
  return found ? { home: found, why: "Android Studio's bundled JDK" } : { home: null, why: 'no JDK 17 or newer found' }
}

;(async () => {
  log(`Swiftgard device run "${label}"\nRepository: ${repo}\nNode ${process.version}\n`)
  const branch = capture('git rev-parse --abbrev-ref HEAD').out
  const commit = capture('git rev-parse --short HEAD').out
  environment.git = `${branch} ${commit}`
  log(`Git: ${environment.git}\n`)

  // ---- tools ----
  const npm = capture('npm --version')
  environment.npm = npm.out
  if (!npm.ok) stop('npm was not found. Install Node.js (the LTS version) and run this again.')

  const adb = findAdb()
  if (!adb) stop('adb was not found on the PATH or in the Android SDK folder. Set ANDROID_HOME to the SDK folder and run this again.')
  environment.adb = adb
  const sdk = path.dirname(path.dirname(adb))
  const java = findJavaHome()
  environment.javaHome = java.home || `(not set: ${java.why})`
  const buildEnv = { CI: 'false' }
  if (java.home) buildEnv.JAVA_HOME = java.home
  if (!process.env.ANDROID_HOME && !process.env.ANDROID_SDK_ROOT && !fs.existsSync(path.join(repo, 'android', 'local.properties'))) buildEnv.ANDROID_HOME = sdk
  log(`npm ${npm.out}\nadb: ${adb}\nJava: ${environment.java} (${java.why}${java.home ? `: ${java.home}` : ''})\n`)

  // ---- phone ----
  capture(`${quote(adb)} start-server`)
  const devices = capture(`${quote(adb)} devices`)
  const lines = devices.out.split(/\r?\n/).slice(1).map(line => line.trim()).filter(Boolean)
  log(`Phones seen by adb:\n${lines.map(line => `  ${line}`).join('\n') || '  (none)'}\n`)
  if (lines.some(line => /unauthorized/.test(line))) stop('The phone has not allowed this computer yet. Unlock it, accept the "Allow USB debugging" prompt, and run this again.')
  const ready = lines.filter(line => /\tdevice$|\sdevice$/.test(line))
  if (ready.length === 0) stop('No phone is connected with USB debugging on.')
  if (ready.length > 1) stop('More than one Android device is connected. Unplug the others, or close any emulator, and run this again.')
  const adbShell = command => capture(`${quote(adb)} shell ${command}`).out
  environment.phone = {
    model: adbShell('getprop ro.product.model'),
    android: adbShell('getprop ro.build.version.release'),
    sdk: adbShell('getprop ro.build.version.sdk'),
    webview: (adbShell('dumpsys webviewupdate').match(/Current WebView package[^\n]*/) || [''])[0].trim(),
    playStoreAppInstalled: /package:com\.swiftgard\.app\s*$/m.test(adbShell('pm list packages com.swiftgard.app')),
    testBuildInstalled: adbShell('pm list packages com.swiftgard.app').includes(PACKAGE),
  }
  log(`Phone: ${environment.phone.model}, Android ${environment.phone.android} (API ${environment.phone.sdk})\n${environment.phone.webview}\n`)
  log(`Play Store app installed: ${environment.phone.playStoreAppInstalled ? 'yes (it is left alone)' : 'no'}. Test build installed: ${environment.phone.testBuildInstalled ? 'yes' : 'no'}.\n`)
  saveEnvironment()
  if (checkOnly) {
    log(`\nCheck finished. Report folder: ${reportDir}\n`)
    return
  }

  // ---- build and install ----
  if (!skipBuild) {
    if (!fs.existsSync(path.join(repo, 'node_modules', '@playwright', 'test'))) {
      if (await run('Install packages', 'npm ci --no-audit --no-fund')) stop('npm ci failed. See the output above.')
    }
    const constants = fs.readFileSync(CONSTANTS, 'utf8')
    if (constants.includes(AS_WEBSITE)) {
      restoreConstants = () => {
        fs.writeFileSync(CONSTANTS, constants)
        restoreConstants = () => {}
      }
      fs.writeFileSync(CONSTANTS, constants.replace(AS_WEBSITE, AS_APP))
      environment.build = 'IS_APK true for the web build, as in the Play Store release'
    } else {
      environment.build = constants.includes(AS_APP) ? 'IS_APK was already true' : 'src/appConstants.js has no IS_APK line, built as it is'
    }
    log(`App setting: ${environment.build}\n`)
    const webBuild = await run('Build the web app', 'npm run build', { env: buildEnv })
    restoreConstants()
    if (webBuild) stop('The web build failed.')
    if (await run('Copy the web app into the Android project', 'npx cap sync android', { env: buildEnv })) stop('cap sync failed.')
    // Named with its folder: cmd.exe does not look in the current folder when
    // NoDefaultCurrentDirectoryInExePath is set.
    const gradle = isWindows ? '.\\gradlew.bat' : './gradlew'
    if (await run('Build the test APK', `${gradle} assembleDebug -Pe2eSuffix=${SUFFIX} --console=plain`, { cwd: path.join(repo, 'android'), env: buildEnv }))
      stop('The Gradle build failed. The lines above the failure say why (a missing SDK platform and a JDK older than 17 are the usual causes).')
    if (!fs.existsSync(APK)) stop(`Gradle finished but ${APK} is missing.`)
    if (await run('Install the test build on the phone', `${quote(adb)} install -r -t ${quote(APK)}`)) stop('Installing the APK failed.')
  } else if (!environment.phone.testBuildInstalled) {
    stop(`--skip-build was given but ${PACKAGE} is not installed on the phone.`)
  } else {
    environment.build = 'reused the test build that was on the phone'
  }
  environment.app = (capture(`${quote(adb)} shell dumpsys package ${PACKAGE}`).out.match(/versionName=\S+/) || [''])[0]
  saveEnvironment()

  // ---- tests ----
  // E2E_NATIVE skips the one test that describes the website build.
  const testEnv = { E2E_ANDROID_PACKAGE: PACKAGE, E2E_APP_URL: 'https://localhost/', E2E_REPORT_DIR: reportDir, E2E_NATIVE: '1' }
  const extra = process.env.E2E_PIXEL_ARGS ? ` ${process.env.E2E_PIXEL_ARGS}` : ''
  const code = await run('Run the device tests', `npx playwright test -c e2e/pixel.config.ts${extra}`, { env: testEnv })
  capture(`${quote(adb)} shell am force-stop ${PACKAGE}`)

  const results = path.join(outDir, 'results.json')
  if (fs.existsSync(results)) {
    const summary = capture(`node e2e/tools/summarize.js ${quote(results)} ${quote(outDir)} ${quote(`Pixel, ${label}`)}`)
    log(`\n${summary.out}\n`)
  }
  environment.finishedAt = new Date().toISOString()
  environment.testExitCode = code
  saveEnvironment()
  log(`\nDone. Report folder: ${reportDir}\n`)
  process.exit(code)
})()
