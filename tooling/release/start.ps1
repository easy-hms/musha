$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
    & .\clinic.exe serve
    if ($LASTEXITCODE -ne 0) { throw "Lara LAN exited with code $LASTEXITCODE." }
} finally {
    Pop-Location
}
