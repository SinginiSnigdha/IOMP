$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $PSScriptRoot

Write-Host "=== Forensic Ledger Setup ===" -ForegroundColor Cyan

# 1. Backend dependencies & migrations
Set-Location (Join-Path $RootDir "backend")
pip install -r requirements.txt
python -m alembic upgrade head

# 2. Blockchain dependencies & compile
Set-Location (Join-Path $RootDir "blockchain")
npm install
npx hardhat compile

# 3. Frontend dependencies & build
Set-Location (Join-Path $RootDir "frontend")
npm install
npm run build

# 4. Import dataset fixtures
Set-Location $RootDir
python database/import_dataset.py

Write-Host "Setup completed successfully." -ForegroundColor Green

