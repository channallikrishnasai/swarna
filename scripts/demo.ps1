# Starts PostgreSQL (if Docker is running), the API and both frontends, then seeds one DEMO transaction.
# Usage: powershell -ExecutionPolicy Bypass -File scripts/demo.ps1 [-Stop] [-NoDocker]
param([switch]$Stop, [switch]$NoDocker)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$pidFile = Join-Path $root "scripts/.demo-pids"
$logDir = Join-Path $root ".logs"

if ($Stop) {
    if (Test-Path $pidFile) {
        # /T also stops the node and uvicorn children that npm and Start-Process spawn.
        Get-Content $pidFile | ForEach-Object { & taskkill /PID ([int]$_) /T /F *> $null }
        Remove-Item $pidFile
    }
    Write-Host "Stopped demo servers. Database container (if any) is still running: docker compose stop db"
    exit 0
}

New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$startedAt = Get-Date

# 1. Database. Falls back to SQLite when Docker is not running.
$dbUrl = "sqlite:///./swarna-dev.db"
$dockerUp = $false
if (-not $NoDocker -and (Get-Command docker -ErrorAction SilentlyContinue)) {
    docker info *> $null
    if ($LASTEXITCODE -eq 0) {
        docker compose up -d db
        for ($i = 0; $i -lt 40; $i++) {
            docker compose exec -T db pg_isready -U swarna -d swarna *> $null
            if ($LASTEXITCODE -eq 0) { $dockerUp = $true; break }
            Start-Sleep -Seconds 1
        }
    }
}
if ($dockerUp) {
    $dbUrl = "postgresql+psycopg://swarna:swarna_dev@127.0.0.1:5432/swarna"
    Write-Host "Database: PostgreSQL (docker compose)"
} else {
    Write-Host "Database: SQLite fallback (Docker not running). Start Docker Desktop and rerun for PostgreSQL."
}
$env:DATABASE_URL = $dbUrl

# 2. Dependencies and signing key (backend/.env is git-ignored).
python -m pip install -q -r backend/requirements.txt
python backend/scripts/gen_key.py
if (-not (Test-Path "node_modules")) { npm install --no-audit --no-fund | Out-Null }

# 3. Servers.
$api = Start-Process -FilePath "python" -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000" -WorkingDirectory (Join-Path $root "backend") -RedirectStandardOutput (Join-Path $logDir "api.log") -RedirectStandardError (Join-Path $logDir "api.err.log") -PassThru -WindowStyle Hidden
$customer = Start-Process -FilePath "npm.cmd" -ArgumentList "run", "dev:customer" -WorkingDirectory $root -RedirectStandardOutput (Join-Path $logDir "customer.log") -RedirectStandardError (Join-Path $logDir "customer.err.log") -PassThru -WindowStyle Hidden
$partner = Start-Process -FilePath "npm.cmd" -ArgumentList "run", "dev:partner" -WorkingDirectory $root -RedirectStandardOutput (Join-Path $logDir "partner.log") -RedirectStandardError (Join-Path $logDir "partner.err.log") -PassThru -WindowStyle Hidden
@($api.Id, $customer.Id, $partner.Id) | Set-Content $pidFile

$urls = @("http://127.0.0.1:8000/api/public-key", "http://127.0.0.1:5173", "http://127.0.0.1:5174")
foreach ($u in $urls) {
    $ok = $false
    for ($i = 0; $i -lt 90; $i++) {
        try { Invoke-WebRequest -Uri $u -UseBasicParsing -TimeoutSec 2 | Out-Null; $ok = $true; break } catch { Start-Sleep -Seconds 1 }
    }
    if (-not $ok) { throw "Server did not start: $u (see .logs/)" }
}

# 4. Seed one DEMO transaction through the API only.
python scripts/demo.py
Write-Host ("Ready in {0:N0}s. Stop with: powershell -File scripts/demo.ps1 -Stop" -f ((Get-Date) - $startedAt).TotalSeconds)
