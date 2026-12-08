<#
.SYNOPSIS
  Build the standalone ManimStage Windows desktop installer (.exe via Tauri v2 NSIS).
.DESCRIPTION
  Runs the full desktop packaging pipeline on Windows:
    1. Ensures Rust/Cargo and Node/npm are available in PATH.
    2. Generates branded ManimStage icons (scripts/generate_icons.py).
    3. Builds the production frontend bundle (frontend/dist).
    4. Builds the self-contained Python 3.12 + Manim CE + FFmpeg portable runtime
       (desktop/src-tauri/resources/runtime).
    5. Installs desktop Tauri CLI dependencies and runs `tauri build --bundles nsis`.
#>

[CmdletBinding()]
param(
    [switch]$SkipIcons,
    [switch]$SkipFrontend,
    [switch]$SkipRuntime,
    [switch]$DownloadFfmpeg
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$env:PYTHONUTF8 = '1'
$env:PYTHONIOENCODING = 'utf-8'

$RootDir = Split-Path -Parent $PSScriptRoot
$FrontendDir = Join-Path $RootDir 'frontend'
$DesktopDir = Join-Path $RootDir 'desktop'
$BackendVenvPython = Join-Path $RootDir 'backend\.venv\Scripts\python.exe'

function Add-PathIfExists {
    param([string]$Dir)
    if ($Dir -and (Test-Path -LiteralPath $Dir)) {
        $parts = $env:PATH -split ';'
        if ($parts -notcontains $Dir) {
            $env:PATH = "$Dir;$env:PATH"
        }
    }
}

# Ensure Cargo, uv, and local FFmpeg are on PATH
Add-PathIfExists (Join-Path $env:USERPROFILE '.cargo\bin')
Add-PathIfExists (Join-Path $env:USERPROFILE '.local\bin')
Add-PathIfExists (Join-Path $env:LOCALAPPDATA 'Programs\ffmpeg\bin')

function Assert-Tool {
    param([string]$Name, [string]$Hint)
    if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
        Write-Host "[ERROR] Required tool '$Name' not found in PATH. $Hint" -ForegroundColor Red
        exit 1
    }
}

Assert-Tool -Name 'cargo' -Hint 'Install Rust via https://rustup.rs/ (x86_64-pc-windows-msvc).'
Assert-Tool -Name 'rustc' -Hint 'Install Rust via https://rustup.rs/ (x86_64-pc-windows-msvc).'
Assert-Tool -Name 'npm.cmd' -Hint 'Install Node.js 20+ LTS.'

# Pick Python runner for build scripts (prefer backend\.venv\Scripts\python.exe)
$BuildPython = $null
if (Test-Path -LiteralPath $BackendVenvPython) {
    $BuildPython = $BackendVenvPython
} else {
    $pyCmd = Get-Command python -ErrorAction SilentlyContinue
    if ($pyCmd) {
        $BuildPython = $pyCmd.Source
    }
}
if (-not $BuildPython) {
    Write-Host '[ERROR] Python 3.11+ not found (expected backend\.venv\Scripts\python.exe or python on PATH).' -ForegroundColor Red
    exit 1
}

Write-Host '======================================================' -ForegroundColor Cyan
Write-Host '  ManimStage Desktop Build (Windows Tauri v2 NSIS)' -ForegroundColor Cyan
Write-Host "  Rust   : $(rustc --version)" -ForegroundColor DarkGray
Write-Host "  Cargo  : $(cargo --version)" -ForegroundColor DarkGray
Write-Host "  Python : $BuildPython" -ForegroundColor DarkGray
Write-Host '======================================================' -ForegroundColor Cyan

# Step 1: Branded Icons
if (-not $SkipIcons) {
    Write-Host '[1/4] Generating branded ManimStage icons...' -ForegroundColor Cyan
    & $BuildPython (Join-Path $RootDir 'scripts\generate_icons.py')
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

# Step 2: Frontend Production Build
if (-not $SkipFrontend) {
    Write-Host '[2/4] Building production frontend (frontend/dist)...' -ForegroundColor Cyan
    Push-Location -LiteralPath $FrontendDir
    try {
        if (-not (Test-Path -LiteralPath (Join-Path $FrontendDir 'node_modules'))) {
            & npm.cmd ci
            if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
        }
        $env:VITE_PLAYGROUND_MODE = $null
        $env:VITE_BASE_PATH = $null
        & npm.cmd run build
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    } finally {
        Pop-Location
    }
}

# Step 3: Portable Python 3.12 + Manim CE + FFmpeg Runtime
if (-not $SkipRuntime) {
    Write-Host '[3/4] Building portable Python 3.12 + Manim CE + FFmpeg runtime...' -ForegroundColor Cyan
    $runtimeArgs = @((Join-Path $RootDir 'scripts\build_portable_runtime.py'))
    if ($DownloadFfmpeg) {
        $runtimeArgs += '--download-ffmpeg'
    }
    & $BuildPython @runtimeArgs
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

# Step 4: Tauri v2 Release Build (NSIS .exe installer)
Write-Host '[4/4] Building Tauri v2 Windows NSIS installer...' -ForegroundColor Cyan
Push-Location -LiteralPath $DesktopDir
try {
    if (-not (Test-Path -LiteralPath (Join-Path $DesktopDir 'node_modules'))) {
        & npm.cmd install
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    }
    & npm.cmd run tauri -- build --bundles nsis
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} finally {
    Pop-Location
}

$nsisDir = Join-Path $DesktopDir 'src-tauri\target\release\bundle\nsis'
$installers = Get-ChildItem -LiteralPath $nsisDir -Filter '*.exe' -ErrorAction SilentlyContinue
if (-not $installers) {
    Write-Host "[ERROR] Expected NSIS installer under $nsisDir, but none was found." -ForegroundColor Red
    exit 1
}

Write-Host '======================================================' -ForegroundColor Green
Write-Host '  Build Complete!' -ForegroundColor Green
foreach ($exe in $installers) {
    $mb = [Math]::Round($exe.Length / 1MB, 2)
    Write-Host "  Installer : $($exe.FullName) ($mb MB)" -ForegroundColor Green
}
Write-Host '======================================================' -ForegroundColor Green
