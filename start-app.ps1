# Start local MySQL 8.4 if port 3306 is not listening
$listening = netstat -ano | Select-String ":3306\s+.*LISTENING"
if (-not $listening) {
  Write-Host "Starting local MySQL 8.4 server..."
  Start-Process -FilePath "C:\Program Files\MySQL\MySQL Server 8.4\bin\mysqld.exe" `
    -ArgumentList '--datadir="c:\Users\krish\Downloads\New folder (2)\mysql-data" --port=3306' `
    -WindowStyle Hidden
  Start-Sleep -Seconds 3
}

Write-Host "Starting StudyGrid server on http://localhost:3000 ..."
node server/index.js
