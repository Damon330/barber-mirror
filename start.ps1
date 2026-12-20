param(
    [switch]$OpenAI,
    [ValidateRange(1024,65535)][int]$Port = 8000
)
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
if (!(Test-Path '.venv/Scripts/python.exe')) {
    python -m venv .venv
    if ($LASTEXITCODE -ne 0) { throw 'Python 3.11 required' }
    .venv/Scripts/python -m pip install -r requirements.txt
    if ($LASTEXITCODE -ne 0) { throw 'Python dependency installation failed' }
}
if (!(Test-Path 'apps/kiosk/out/index.html')) {
    Push-Location apps/kiosk
    try {
        npm ci
        if ($LASTEXITCODE -ne 0) { throw 'npm install failed' }
        npm run build
        if ($LASTEXITCODE -ne 0) { throw 'Web build failed' }
    } finally { Pop-Location }
}
if ($OpenAI) {
    .venv/Scripts/python -m scripts.openai_server $Port
} else {
    .venv/Scripts/python -m uvicorn services.api.main:app --host 127.0.0.1 --port $Port --no-access-log
}
