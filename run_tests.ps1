# Run the Casper black-box test suite.
# Assumes the Casper service is already running on :8000.
# Override with $env:CASPER_TEST_URL = "http://other:8000" before invoking.

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

$venv = Join-Path $root ".venv\Scripts\python.exe"
if (-not (Test-Path $venv)) {
    Write-Error ".venv not found at $venv. Run setup before this script."
    exit 1
}

# pytest is installed via requirements-dev.txt; install on demand for fresh checkouts.
& $venv -c "import pytest" 2>$null
if ($LASTEXITCODE -ne 0) {
    Write-Host "Installing dev dependencies..."
    & $venv -m pip install -r requirements-dev.txt
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

& $venv -m pytest tests/ -v
exit $LASTEXITCODE
