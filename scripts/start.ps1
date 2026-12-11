$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $PSScriptRoot

Write-Host "=== Starting Forensic Ledger Services ===" -ForegroundColor Cyan

# 1. Start Hardhat local blockchain node
$bcProc = Start-Process -FilePath "powershell.exe" -ArgumentList "-NoExit", "-Command", "Set-Location '$RootDir\blockchain'; npx hardhat node" -PassThru
Start-Sleep -Seconds 4

# 2. Deploy smart contracts to localhost
Set-Location (Join-Path $RootDir "blockchain")
npx hardhat run scripts/deploy.js --network localhost

# 3. Ensure dataset imported & anchored
Set-Location $RootDir
python database/import_dataset.py

# 4. Start FastAPI backend
$apiProc = Start-Process -FilePath "powershell.exe" -ArgumentList "-NoExit", "-Command", "Set-Location '$RootDir\backend'; python -m uvicorn app.main:app --host 127.0.0.1 --port 8000" -PassThru

# 5. Start React Vite frontend
$uiProc = Start-Process -FilePath "powershell.exe" -ArgumentList "-NoExit", "-Command", "Set-Location '$RootDir\frontend'; npm run dev" -PassThru

Write-Host "Services started:" -ForegroundColor Green
Write-Host "  Hardhat RPC : http://127.0.0.1:8545 (PID $($bcProc.Id))"
Write-Host "  FastAPI API : http://127.0.0.1:8000/docs (PID $($apiProc.Id))"
Write-Host "  Frontend UI : http://127.0.0.1:5173 (PID $($uiProc.Id))"

