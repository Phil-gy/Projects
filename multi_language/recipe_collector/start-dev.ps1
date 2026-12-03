param(
    [string]$NodePath,
    [string]$PythonPath,
    [switch]$CheckOnly,
    [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'
$projectRoot = $PSScriptRoot
$backendRoot = Join-Path $projectRoot 'backend'
$frontendRoot = Join-Path $projectRoot 'frontend'
$services = @()

function Check-Exit([string]$message) {
    if ($LASTEXITCODE -ne 0) { throw $message }
}

function Test-Port([int]$port) {
    $client = New-Object System.Net.Sockets.TcpClient
    try { $client.Connect('127.0.0.1', $port); return $true }
    catch { return $false }
    finally { $client.Dispose() }
}

try {
    if (!$NodePath) {
        $nodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
        if ($nodeCommand) { $NodePath = $nodeCommand.Source }
    }
    if (!$NodePath -or !(Test-Path -LiteralPath $NodePath)) { throw 'Install Node.js 22 LTS, then reopen this starter.' }
    $nodeVersion = & $NodePath --version
    Check-Exit 'Could not run Node.js.'
    if ([version]$nodeVersion.TrimStart('v') -lt [version]'22.0.0') {
        throw "Node.js $nodeVersion is too old. Install Node.js 22 LTS, reopen your terminal and run start-dev.bat again."
    }
    $env:PATH = (Split-Path $NodePath) + ';' + $env:PATH
    $npmPath = Join-Path (Split-Path $NodePath) 'npm.cmd'
    if (!(Test-Path -LiteralPath $npmPath)) {
        $npmCommand = Get-Command npm.cmd -ErrorAction SilentlyContinue
        if (!$npmCommand) { throw 'npm.cmd is missing. Reinstall Node.js 22 LTS.' }
        $npmPath = $npmCommand.Source
    }

    $venvPython = @('backend\.venv\Scripts\python.exe', 'backend\venv\Scripts\python.exe') |
        ForEach-Object { Join-Path $projectRoot $_ } |
        Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
    if (!$PythonPath -and $venvPython) { $PythonPath = $venvPython }
    if (!$PythonPath) {
        $pythonCandidates = @()
        $pythonCommand = Get-Command python.exe -ErrorAction SilentlyContinue
        if ($pythonCommand) {
            $pythonCandidates += $pythonCommand.Source
            $pythonParent = Split-Path (Split-Path $pythonCommand.Source)
            $pythonCandidates += Get-ChildItem -Path (Join-Path $pythonParent 'Python*\python.exe') -ErrorAction SilentlyContinue |
                Sort-Object FullName -Descending | Select-Object -ExpandProperty FullName
        }
        $pythonCandidates += Get-ChildItem -Path "$env:LOCALAPPDATA\Programs\Python\Python*\python.exe" -ErrorAction SilentlyContinue |
            Sort-Object FullName -Descending | Select-Object -ExpandProperty FullName
        foreach ($candidate in $pythonCandidates) {
            $version = & $candidate -c 'import sys; print(str(sys.version_info.major) + chr(46) + str(sys.version_info.minor))' 2>$null
            if ($LASTEXITCODE -eq 0 -and [version]$version -ge [version]'3.12') { $PythonPath = $candidate; break }
        }
    }
    if (!$PythonPath) { throw 'Install Python 3.12 or newer, then reopen this starter.' }
    & $PythonPath -c 'import sys; sys.exit(0 if sys.version_info >= (3,12) else 1)'
    Check-Exit 'Python 3.12 or newer is required. Update the old backend virtual environment or pass -PythonPath.'
    if ($venvPython) {
        & $venvPython -c 'import sys; sys.exit(0 if sys.version_info >= (3,12) else 1)'
        Check-Exit 'The backend virtual environment is too old. Rename backend/venv or backend/.venv, then restart with Python 3.12+.'
    }
    foreach ($port in @(3000, 8000)) {
        if (Test-Port $port) { throw "Port $port is already in use. Stop the old local server before restarting." }
    }
    Write-Host "Node: $nodeVersion | Python: $PythonPath"
    if ($CheckOnly) { Write-Host 'Prerequisites and ports are OK. No files or services changed.'; exit 0 }

    if (!$venvPython) {
        $venvRoot = Join-Path $backendRoot '.venv'
        & $PythonPath -m venv $venvRoot
        Check-Exit 'Could not create backend/.venv.'
        $venvPython = Join-Path $venvRoot 'Scripts\python.exe'
    }
    $requirements = Join-Path $backendRoot 'requirements.txt'
    $stamp = Join-Path (Split-Path (Split-Path $venvPython)) '.requirements.sha256'
    $requirementsHash = (Get-FileHash -LiteralPath $requirements -Algorithm SHA256).Hash
    if (!(Test-Path -LiteralPath $stamp) -or (Get-Content -LiteralPath $stamp -Raw).Trim() -ne $requirementsHash) {
        & $venvPython -m pip install -r $requirements
        Check-Exit 'Backend dependency installation failed. See the pip error above.'
        Set-Content -LiteralPath $stamp -Value $requirementsHash -Encoding ASCII
    }
    $backendEnv = Join-Path $backendRoot '.env'
    if (!(Test-Path -LiteralPath $backendEnv)) {
        $password = & $venvPython -c 'import secrets; print(secrets.token_urlsafe(18))'
        Check-Exit 'Could not generate local credentials.'
        $secret = & $venvPython -c 'import secrets; print(secrets.token_urlsafe(48))'
        Check-Exit 'Could not generate local credentials.'
        @("ADMIN_PASSWORD=$password", "JWT_SECRET=$secret", 'DATABASE_URL=sqlite:///./recipes.db', 'BROWSER_IMPORT_ENABLED=false') |
            Set-Content -LiteralPath $backendEnv -Encoding ASCII
        Write-Host 'Created backend/.env with random local credentials. Find ADMIN_PASSWORD there to log in.'
    }
    Push-Location $backendRoot
    try {
        & $venvPython -c 'from app.config import validate_auth_config; validate_auth_config()'
        Check-Exit 'Check ADMIN_PASSWORD (12+ characters) and JWT_SECRET (32+ characters) in backend/.env.'
    } finally { Pop-Location }

    Push-Location $frontendRoot
    try {
        if (!(Test-Path -LiteralPath 'node_modules/next/dist/bin/next')) {
            & $npmPath ci
            Check-Exit 'Frontend dependency installation failed. See the npm error above.'
        }
    } finally { Pop-Location }

    # Local mode always uses the local database and API, even if a shell contains Railway variables.
    $env:DATABASE_URL = 'sqlite:///./recipes.db'
    $env:API_BASE_URL = 'http://127.0.0.1:8000'
    $logRoot = Join-Path $projectRoot 'logs'
    New-Item -ItemType Directory -Path $logRoot -Force | Out-Null
    $services += Start-Process -FilePath $venvPython -ArgumentList @('-m', 'uvicorn', 'app.main:app', '--reload', '--host', '127.0.0.1', '--port', '8000') -WorkingDirectory $backendRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $logRoot 'backend.log') -RedirectStandardError (Join-Path $logRoot 'backend-error.log')
    $nextCli = Join-Path $frontendRoot 'node_modules\next\dist\bin\next'
    $services += Start-Process -FilePath $NodePath -ArgumentList @(('"' + $nextCli + '"'), 'dev', '--hostname', '127.0.0.1', '--port', '3000') -WorkingDirectory $frontendRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $logRoot 'frontend.log') -RedirectStandardError (Join-Path $logRoot 'frontend-error.log')
    Write-Host "Starting local servers. Logs: $logRoot"
    $ready = $false
    for ($attempt = 0; $attempt -lt 60; $attempt++) {
        if (@($services | Where-Object { $_.HasExited }).Count) { throw 'A server exited. See logs/backend-error.log and logs/frontend-error.log.' }
        try {
            $backend = Invoke-WebRequest -Uri 'http://127.0.0.1:8000/openapi.json' -UseBasicParsing -TimeoutSec 2
            $frontend = Invoke-WebRequest -Uri 'http://127.0.0.1:3000' -UseBasicParsing -TimeoutSec 2
            if ($backend.StatusCode -eq 200 -and $frontend.StatusCode -eq 200) { $ready = $true; break }
        } catch { Start-Sleep -Seconds 1 }
    }
    if (!$ready) { throw 'Startup timed out. Check the log files for the exact error.' }
    Write-Host 'Ready: http://127.0.0.1:3000 | API docs: http://127.0.0.1:8000/docs'
    Write-Host 'Changes reload automatically. Keep this window open; press Ctrl+C to stop both servers.'
    if (!$NoBrowser) { Start-Process 'http://127.0.0.1:3000' }
    while ($true) {
        Start-Sleep -Seconds 1
        if (@($services | Where-Object { $_.HasExited }).Count) { throw 'A server stopped. Check the logs.' }
    }
} catch {
    Write-Host "`nStartup failed: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
} finally {
    foreach ($service in $services) {
        if (!$service.HasExited) { & taskkill.exe /PID $service.Id /T /F 2>$null | Out-Null }
    }
}
