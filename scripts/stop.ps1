Write-Host "Stopping Forensic Ledger development processes..." -ForegroundColor Yellow
Get-Process -Name "node", "uvicorn", "python" -ErrorAction SilentlyContinue | Where-Object {
    $_.MainWindowTitle -like "*Forensic*" -or $_.CommandLine -like "*hardhat*" -or $_.CommandLine -like "*uvicorn*"
} | Stop-Process -Force -ErrorAction SilentlyContinue
Write-Host "Done." -ForegroundColor Green

