# One command to bring the whole platform up:  .\start.ps1
# Docker Desktop -> database -> migrations -> backend (3001) -> frontend (5173). Safe to run again; anything already up is left alone.
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
function Say($m) { Write-Host "[start] $m" -ForegroundColor Cyan }
function Listening($port) { [bool](Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue) }
function WaitFor($what, $timeoutSec, [scriptblock]$test) {
  $end = (Get-Date).AddSeconds($timeoutSec)
  while ((Get-Date) -lt $end) { if (& $test) { return } Start-Sleep -Seconds 2 }
  throw "Timed out waiting for $what"
}
function DockerReady { docker info *> $null; return ($LASTEXITCODE -eq 0) }

# 1. Docker engine
if (-not (DockerReady)) {
  $exe = Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop\Docker Desktop.exe'
  if (-not (Test-Path $exe)) { $exe = 'C:\Program Files\Docker\Docker\Docker Desktop.exe' }
  if (-not (Test-Path $exe)) { throw 'Docker Desktop is not installed where expected. Start it by hand, then run this again.' }
  Say 'Starting Docker Desktop (first start can take a minute)...'
  Start-Process $exe
  WaitFor 'the Docker engine' 240 { DockerReady }
}
Say 'Docker is up.'

# 2. Database
Push-Location $root
$ErrorActionPreference = 'Continue'   # docker writes progress to stderr, which is not a failure
docker compose -f docker-compose.dev.yml up -d db 2>&1 | Out-Null
$ok = ($LASTEXITCODE -eq 0)
$ErrorActionPreference = 'Stop'
if (-not $ok) { throw 'docker compose failed' }
Pop-Location
WaitFor 'the database to be healthy' 90 { (docker inspect -f '{{.State.Health.Status}}' scrapier-platform-db-1 2>$null) -eq 'healthy' }
Say 'Database is healthy.'

# 3. Backend (applies any new migrations first)
$be = Join-Path $root 'backend'
if (-not (Test-Path (Join-Path $be 'node_modules'))) { Say 'Installing backend packages...'; Push-Location $be; npm install; Pop-Location }
if (-not (Listening 3001)) {
  Push-Location $be
  node --env-file=.env node_modules/prisma/build/index.js migrate deploy
  if ($LASTEXITCODE -ne 0) { throw 'Database migration failed' }
  Pop-Location
  Say 'Starting backend on :3001...'
  Start-Process -WindowStyle Hidden -WorkingDirectory $be -FilePath node -ArgumentList '--watch', '--env-file=.env', 'src/server.js'
  WaitFor 'the backend' 60 { Listening 3001 }
}
Say 'Backend is up.'

# 4. Frontend
$fe = Join-Path $root 'frontend'
if (-not (Test-Path (Join-Path $fe 'node_modules'))) { Say 'Installing frontend packages...'; Push-Location $fe; npm install; Pop-Location }
if (-not (Listening 5173)) {
  Say 'Starting frontend on :5173...'
  Start-Process -WindowStyle Hidden -WorkingDirectory $fe -FilePath cmd.exe -ArgumentList '/c', 'npx vite --host 127.0.0.1'
  WaitFor 'the frontend' 60 { Listening 5173 }
}
Say 'Frontend is up.'
Write-Host "`nScrapier is running:  http://localhost:5173" -ForegroundColor Green
Write-Host 'To stop it: .\stop.ps1 (the database container keeps its data).'
