# Builds the Windows installers for both versions:
#   orbit\desktop\dist\Orbit-Setup-<version>.exe
#   orbit-lite\desktop\dist\Orbit-Lite-Setup-<version>.exe
# Needs: Node.js 20+, Python 3.10+ (only to package the Spotify helper; users don't need Python).
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$work = Join-Path $root '.build'
New-Item -ItemType Directory -Force $work | Out-Null

# 1. Spotify helper -> orbit-helper.exe (PyInstaller, in its own virtual environment)
$venv = Join-Path $work 'venv'
if (-not (Test-Path "$venv\Scripts\python.exe")) { py -3 -m venv $venv }
& "$venv\Scripts\python.exe" -m pip install --quiet --disable-pip-version-check pyinstaller
& "$venv\Scripts\pyinstaller.exe" --noconfirm --onefile --noconsole --name orbit-helper `
  --add-data "$root\orbit\index.html;." --distpath "$work\helper" --workpath "$work\pyi" --specpath "$work\pyi" "$root\orbit\server.py"

# 2. Each app: copy the helper next to it, install dependencies, build the installer
foreach ($v in 'orbit', 'orbit-lite') {
  New-Item -ItemType Directory -Force "$root\$v\helper-dist" | Out-Null
  Copy-Item "$work\helper\orbit-helper.exe" "$root\$v\helper-dist\orbit-helper.exe" -Force
  Push-Location "$root\$v\desktop"
  try {
    npm install --no-fund --no-audit
    $env:CSC_IDENTITY_AUTO_DISCOVERY = 'false'   # unsigned build
    npx electron-builder --win nsis
  } finally { Remove-Item env:CSC_IDENTITY_AUTO_DISCOVERY -ErrorAction SilentlyContinue; Pop-Location }
}
Get-ChildItem "$root\*\desktop\dist\*.exe" | ForEach-Object { "built: $($_.FullName)" }
