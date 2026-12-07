<#
.SYNOPSIS
  ManimStage Windows one-click local development launcher.
.DESCRIPTION
  Starts the FastAPI backend (127.0.0.1:8765) using backend\.venv\Scripts\python.exe
  and the Vite frontend dev server (127.0.0.1:5173), automatically augmenting PATH
  for WinGet FFmpeg / MiKTeX / TeX Live, bootstrapping backend\.venv via uv or standard
  python -m venv if needed, and cleaning up child process trees on Ctrl+C.
#>

[CmdletBinding()]
param(
    [switch]$NoReload,
    [switch]$OpenBrowser,
    [int]$BackendPort = 8765,
    [int]$FrontendPort = 5173
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$env:PYTHONUTF8 = '1'
$env:PYTHONIOENCODING = 'utf-8'

$RootDir = Split-Path -Parent $PSScriptRoot
$BackendDir = Join-Path $RootDir 'backend'
$FrontendDir = Join-Path $RootDir 'frontend'
$VenvDir = Join-Path $BackendDir '.venv'
$VenvPython = Join-Path $VenvDir 'Scripts\python.exe'

function Add-PathIfExists {
    param([string]$Dir)
    if ($Dir -and (Test-Path -LiteralPath $Dir)) {
        $parts = $env:PATH -split ';'
        if ($parts -notcontains $Dir) {
            $env:PATH = "$Dir;$env:PATH"
        }
    }
}

# Refresh PATH from User/Machine registry so freshly installed WinGet packages are visible
$regPaths = @(
    [Environment]::GetEnvironmentVariable('Path', 'User'),
    [Environment]::GetEnvironmentVariable('Path', 'Machine')
) -join ';'
foreach ($p in ($regPaths -split ';')) {
    Add-PathIfExists $p.Trim()
}

# Augment PATH with common WinGet / uv / FFmpeg / LaTeX locations on Windows
Add-PathIfExists (Join-Path $env:USERPROFILE '.local\bin')
Add-PathIfExists (Join-Path $env:LOCALAPPDATA 'Programs\ffmpeg\bin')
Add-PathIfExists (Join-Path $env:LOCALAPPDATA 'Microsoft\WinGet\Links')
Add-PathIfExists (Join-Path $env:LOCALAPPDATA 'Programs\MiKTeX\miktex\bin\x64')
Add-PathIfExists (Join-Path $env:ProgramFiles 'MiKTeX\miktex\bin\x64')
Add-PathIfExists (Join-Path $env:LOCALAPPDATA 'Programs\texlive\bin\windows')
Add-PathIfExists (Join-Path $env:APPDATA 'TinyTeX\bin\windows')

# Discover WinGet Gyan.FFmpeg bin directories if link shim isn't in PATH yet
$wingetPkgs = Join-Path $env:LOCALAPPDATA 'Microsoft\WinGet\Packages'
if (Test-Path -LiteralPath $wingetPkgs) {
    Get-ChildItem -LiteralPath $wingetPkgs -Directory -Filter 'Gyan.FFmpeg*' -ErrorAction SilentlyContinue | ForEach-Object {
        Get-ChildItem -LiteralPath $_.FullName -Directory -Recurse -Depth 2 -Filter 'bin' -ErrorAction SilentlyContinue | ForEach-Object {
            Add-PathIfExists $_.FullName
        }
    }
}

# Discover TeX Live Windows bin directory if installed
if (Test-Path 'C:\texlive') {
    Get-ChildItem -LiteralPath 'C:\texlive' -Directory -ErrorAction SilentlyContinue | ForEach-Object {
        Add-PathIfExists (Join-Path $_.FullName 'bin\windows')
    }
}

# Bootstrap backend virtualenv automatically (prefer uv if installed, else standard python -m venv)
if (-not (Test-Path -LiteralPath $VenvPython)) {
    Write-Host '[INFO] Backend virtualenv not found; bootstrapping backend\.venv ...' -ForegroundColor Cyan
    $UvCmd = Get-Command uv -ErrorAction SilentlyContinue
    if ($UvCmd) {
        & $UvCmd.Source venv --python 3.12 $VenvDir
        & $UvCmd.Source pip install --python $VenvPython -e $BackendDir
    } else {
        $SysPython = $null
        $PyLauncher = Get-Command py -ErrorAction SilentlyContinue
        if ($PyLauncher) {
            try {
                & $PyLauncher.Source -3 --version 2>&1 | Out-Null
                if ($LASTEXITCODE -eq 0) {
                    & $PyLauncher.Source -3 -m venv $VenvDir
                    $SysPython = $VenvPython
                }
            } catch {
                $SysPython = $null
            }
        }
        if (-not $SysPython) {
            $PyCmd = Get-Command python -ErrorAction SilentlyContinue
            if (-not $PyCmd) {
                Write-Host '[ERROR] Neither uv nor Python 3.11+ was found in PATH.' -ForegroundColor Red
                Write-Host 'Please install Python 3.12 (https://www.python.org/downloads/) or uv (winget install Astral-Sh.uv).' -ForegroundColor Yellow
                exit 1
            }
            & $PyCmd.Source -m venv $VenvDir
        }
        & $VenvPython -m pip install --upgrade pip
        & $VenvPython -m pip install -e $BackendDir
    }
}

$NpmCmd = (Get-Command npm.cmd -ErrorAction SilentlyContinue)
if (-not $NpmCmd) {
    Write-Host '[ERROR] npm.cmd not found in PATH. Please install Node.js.' -ForegroundColor Red
    exit 1
}

if (-not (Test-Path -LiteralPath (Join-Path $FrontendDir 'node_modules'))) {
    Write-Host '[INFO] Installing frontend dependencies (npm.cmd install)...' -ForegroundColor Cyan
    Push-Location -LiteralPath $FrontendDir
    try {
        & $NpmCmd.Source install
    } finally {
        Pop-Location
    }
}

$backendArgs = @('-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', "$BackendPort")
if (-not $NoReload) {
    $backendArgs += '--reload'
}

Write-Host '======================================================' -ForegroundColor Cyan
Write-Host '  ManimStage v2.2 Local Dev Server' -ForegroundColor Cyan
Write-Host "  Frontend : http://127.0.0.1:$FrontendPort" -ForegroundColor Green
Write-Host "  Backend  : http://127.0.0.1:$BackendPort" -ForegroundColor Green
Write-Host "  API Docs : http://127.0.0.1:$BackendPort/docs" -ForegroundColor Green
Write-Host '  Press Ctrl+C to stop both services.' -ForegroundColor DarkGray
Write-Host '======================================================' -ForegroundColor Cyan

$backendProc = $null
$frontendProc = $null

function Stop-ProcessTree {
    param([System.Diagnostics.Process]$Proc, [string]$Label)
    if ($null -ne $Proc) {
        try {
            if (-not $Proc.HasExited) {
                Write-Host "[STOP] Stopping $Label (PID $($Proc.Id))..." -ForegroundColor Yellow
                & taskkill.exe /T /F /PID $Proc.Id 2>&1 | Out-Null
            }
        } catch {
            # Ignore cleanup errors if process already exited
        }
    }
}

try {
    $backendProc = Start-Process -FilePath $VenvPython `
        -ArgumentList $backendArgs `
        -WorkingDirectory $BackendDir `
        -NoNewWindow `
        -PassThru

    $frontendProc = Start-Process -FilePath $NpmCmd.Source `
        -ArgumentList @('run', 'dev', '--', '--port', "$FrontendPort") `
        -WorkingDirectory $FrontendDir `
        -NoNewWindow `
        -PassThru

    $frontendUrl = "http://127.0.0.1:$FrontendPort"
    $browserOpened = $false
    $browserDeadline = (Get-Date).AddSeconds(20)

    while (-not $backendProc.HasExited -and -not $frontendProc.HasExited) {
        if ($OpenBrowser -and -not $browserOpened -and (Get-Date) -lt $browserDeadline) {
            $tcp = $null
            try {
                $tcp = New-Object System.Net.Sockets.TcpClient
                $connectTask = $tcp.ConnectAsync('127.0.0.1', $FrontendPort)
                if ($connectTask.Wait(150) -and $tcp.Connected) {
                    $browserOpened = $true
                    Write-Host "[OPEN] Opening browser at $frontendUrl ..." -ForegroundColor Green
                    Start-Process $frontendUrl
                }
            } catch {
                # Server still starting up; retry on next tick
            } finally {
                if ($null -ne $tcp) {
                    $tcp.Dispose()
                }
            }
        }
        Start-Sleep -Milliseconds 400
    }

    if ($backendProc.HasExited) {
        Write-Host "[WARN] Backend exited with code $($backendProc.ExitCode)." -ForegroundColor Yellow
    }
    if ($frontendProc.HasExited) {
        Write-Host "[WARN] Frontend exited with code $($frontendProc.ExitCode)." -ForegroundColor Yellow
    }
} finally {
    Stop-ProcessTree -Proc $frontendProc -Label 'Frontend (Vite)'
    Stop-ProcessTree -Proc $backendProc -Label 'Backend (Uvicorn)'
    Write-Host '[DONE] ManimStage dev servers stopped.' -ForegroundColor Cyan
}
