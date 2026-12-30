# Runs the app in Expo Go on an Android phone connected by USB.
$ErrorActionPreference = 'Stop'

$sdk = @($env:ANDROID_HOME, "$env:LOCALAPPDATA\Android\Sdk", "${env:ProgramFiles(x86)}\Android\android-sdk") |
    Where-Object { $_ -and (Test-Path "$_\platform-tools\adb.exe") } |
    Select-Object -First 1
if (-not $sdk) { Write-Host 'Android platform tools were not found. Install Android Studio first.'; exit 1 }

$env:ANDROID_HOME = $sdk
$adb = "$sdk\platform-tools\adb.exe"

$phones = @(& $adb devices | Select-Object -Skip 1 | Where-Object { $_ -match "\tdevice$" })
if ($phones.Count -eq 0) {
    Write-Host 'No phone found. Turn on USB debugging, plug the phone in, and accept the prompt on its screen.'
    exit 1
}

# Lets the phone reach the API on this PC at http://localhost:5239
& $adb reverse tcp:5239 tcp:5239
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

npx expo start --go --android --localhost
exit $LASTEXITCODE
