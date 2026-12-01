# Builds the signed release bundle for Google Play.
#
#   powershell -ExecutionPolicy Bypass -File android\build-release.ps1 -Keystore <upload keystore>
#
# Run it from a clean checkout of the tagged release commit. It runs npm ci,
# builds the web app, copies it into the Android project and runs
# gradlew bundleRelease. It asks for the keystore password itself and hands it
# to Gradle through the SWIFTGARD_ environment variables for this run only, so
# the password is never stored or shown. The bundle is written to
# android\app\build\outputs\bundle\release\swiftgard-<versionName>-<versionCode>.aab.
#
# -Keystore      the upload keystore (default: $env:SWIFTGARD_KEYSTORE)
# -KeyAlias      the key in it (default: upload)
# -AskKeyPassword  also ask for the key's own password, for a keystore whose
#                  key has a different password from the keystore

param(
  [string]$Keystore = $env:SWIFTGARD_KEYSTORE,
  [string]$KeyAlias = 'upload',
  [switch]$AskKeyPassword
)

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

function Stop-Build($message) {
  Write-Host ''
  Write-Host "Stopped: $message" -ForegroundColor Red
  exit 1
}

function Invoke-Step($what, [scriptblock]$command) {
  Write-Host ''
  Write-Host "== $what"
  & $command
  if ($LASTEXITCODE -ne 0) { Stop-Build "$what failed (exit code $LASTEXITCODE)." }
}

# Tools. Node, Java and the Android SDK are found where Android Studio and the
# Node installer put them when they are not already set up.
if (-not (Get-Command node -ErrorAction SilentlyContinue) -and (Test-Path 'C:\Program Files\nodejs\node.exe')) {
  $env:PATH = "C:\Program Files\nodejs;$env:PATH"
}
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Stop-Build 'Node.js is not installed or not on the PATH.' }
if (-not $env:JAVA_HOME -and (Test-Path 'C:\Program Files\Android\Android Studio\jbr\bin\java.exe')) {
  $env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr'
}
if (-not $env:JAVA_HOME) { Stop-Build 'JAVA_HOME is not set and Android Studio''s JDK was not found.' }
if (-not $env:ANDROID_HOME -and -not (Test-Path 'android\local.properties') -and (Test-Path "$env:LOCALAPPDATA\Android\Sdk")) {
  $env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
}

# The keystore.
if (-not $Keystore) { $Keystore = Read-Host 'Path to the upload keystore' }
if (-not (Test-Path $Keystore -PathType Leaf)) { Stop-Build "There is no keystore at $Keystore." }
$Keystore = (Resolve-Path $Keystore).Path

# The source. A release is built from a clean, tagged commit, so the bundle
# can always be traced back to it.
$changes = cmd /c 'git status --porcelain 2>nul'
if ($changes) { Stop-Build "The working tree has changes. Commit or remove them first:`n$($changes -join "`n")" }
$tag = cmd /c 'git describe --tags --exact-match 2>nul'
$commit = cmd /c 'git rev-parse --short HEAD 2>nul'
if (-not $tag) { Write-Warning "Commit $commit has no tag. Play releases are built from a tagged commit, for example v3.0.1." }

$gradleFile = Get-Content 'android\app\build.gradle' -Raw
$versionCode = [regex]::Match($gradleFile, 'versionCode\s+(\d+)').Groups[1].Value
$versionName = [regex]::Match($gradleFile, 'versionName\s+"([^"]+)"').Groups[1].Value
Write-Host "Building Swiftgard $versionName (versionCode $versionCode) from $commit $tag"

Invoke-Step 'npm ci' { cmd /c 'npm ci --no-audit --no-fund' }
Invoke-Step 'Web build' { cmd /c 'npm run build' }
Invoke-Step 'Copy the web build into the Android project' { cmd /c 'npx cap sync android' }

$bundleDir = 'android\app\build\outputs\bundle\release'
if (Test-Path $bundleDir) { Remove-Item "$bundleDir\*.aab" -Force }

Write-Host ''
$storeSecret = Read-Host 'Keystore password' -AsSecureString
$keySecret = if ($AskKeyPassword) { Read-Host 'Key password' -AsSecureString } else { $null }
$storePtr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($storeSecret)
$keyPtr = if ($keySecret) { [Runtime.InteropServices.Marshal]::SecureStringToBSTR($keySecret) } else { [IntPtr]::Zero }
try {
  $env:SWIFTGARD_KEYSTORE = $Keystore
  $env:SWIFTGARD_KEY_ALIAS = $KeyAlias
  $env:SWIFTGARD_KEYSTORE_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($storePtr)
  if ($keyPtr -ne [IntPtr]::Zero) { $env:SWIFTGARD_KEY_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($keyPtr) }
  # --no-daemon, so no Gradle process keeps the password after the build.
  Write-Host ''
  Write-Host '== Signed release bundle'
  Push-Location android
  cmd /c '.\gradlew.bat bundleRelease --no-daemon --console=plain'
  $gradleExit = $LASTEXITCODE
  Pop-Location
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($storePtr)
  if ($keyPtr -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($keyPtr) }
  foreach ($name in 'SWIFTGARD_KEYSTORE', 'SWIFTGARD_KEY_ALIAS', 'SWIFTGARD_KEYSTORE_PASSWORD', 'SWIFTGARD_KEY_PASSWORD') {
    Remove-Item "Env:$name" -ErrorAction SilentlyContinue
  }
}
if ($gradleExit -ne 0) { Stop-Build "Gradle failed (exit code $gradleExit). A wrong password shows as 'Keystore was tampered with, or password was incorrect'." }

$built = Join-Path $bundleDir 'app-release.aab'
if (-not (Test-Path $built)) { Stop-Build "Gradle finished but $built is missing." }
$bundle = Join-Path $bundleDir "swiftgard-$versionName-$versionCode.aab"
Move-Item $built $bundle -Force

# Who signed it. Play only accepts the bundle if this is the upload key it knows.
$certificate = & "$env:JAVA_HOME\bin\keytool.exe" -printcert -jarfile $bundle 2>&1
$signer = ($certificate | Select-String 'Owner:' | Select-Object -First 1).Line
$fingerprint = ($certificate | Select-String 'SHA256:' | Select-Object -First 1).Line
if (-not $fingerprint) { Stop-Build "$bundle is not signed." }

Write-Host ''
Write-Host "Done: $((Resolve-Path $bundle).Path)" -ForegroundColor Green
Write-Host "Version $versionName, versionCode $versionCode, from $commit $tag"
Write-Host "Signed by $($signer.Trim() -replace '^Owner:\s*', '')"
Write-Host "Certificate $($fingerprint.Trim())"
