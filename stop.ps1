# Stops the backend (3001) and frontend (5173) servers. The database container is left running; its data is never touched.
foreach ($port in 3001, 5173) {
  Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue | ForEach-Object {
    Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue
    Write-Host "Stopped the server on :$port"
  }
}
Write-Host 'To stop the database too:  docker compose -f docker-compose.dev.yml stop db'
