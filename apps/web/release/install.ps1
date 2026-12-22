param([string]$Destination = (Join-Path $env:LOCALAPPDATA 'Lara LAN'))
$ErrorActionPreference = 'Stop'

$Destination = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Destination)
if (Test-Path -LiteralPath $Destination) {
    throw 'Installation directory already exists. Existing installations are never overwritten.'
}
$parent = Split-Path -Parent $Destination
$null = [IO.Directory]::CreateDirectory($parent)
$staging = Join-Path $parent ('.lara-lan-install-' + [guid]::NewGuid())
$null = [IO.Directory]::CreateDirectory($staging)

try {
    foreach ($item in 'clinic.exe', 'public', 'start.ps1', 'LAN-DEPLOYMENT.md') {
        Copy-Item -LiteralPath (Join-Path $PSScriptRoot $item) -Destination $staging -Recurse
    }
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'install.env') -Destination (Join-Path $staging '.env')
    $null = [IO.Directory]::CreateDirectory((Join-Path $staging 'storage'))

    Push-Location -LiteralPath $staging
    $previousDatabase = $env:DATABASE_URL
    $previousAppKey = $env:APP_KEY
    try {
        $env:DATABASE_URL = 'sqlite:storage/database.sqlite'
        Remove-Item Env:APP_KEY -ErrorAction SilentlyContinue
        & .\clinic.exe key:generate
        if ($LASTEXITCODE -ne 0) { throw 'Could not generate the clinic key.' }
        & .\clinic.exe migrate --force
        if ($LASTEXITCODE -ne 0) { throw 'Could not migrate the clinic database.' }
        Write-Host 'Create the first clinic administrator. The password is not echoed.'
        & .\clinic.exe staff:add-admin
        if ($LASTEXITCODE -ne 0) { throw 'Could not create the clinic administrator.' }
    } finally {
        $env:DATABASE_URL = $previousDatabase
        $env:APP_KEY = $previousAppKey
        Pop-Location
    }

    [IO.Directory]::Move($staging, $Destination)
    Write-Host "Installed to: $Destination"
    Write-Host ('Start the clinic: & "' + (Join-Path $Destination 'start.ps1') + '"')
    Write-Host 'Then sign in at http://127.0.0.1:8000/login.'
} finally {
    if (Test-Path -LiteralPath $staging) { Remove-Item -LiteralPath $staging -Recurse -Force }
}
