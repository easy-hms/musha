param([string]$Destination = (Join-Path $env:LOCALAPPDATA 'Easy HMS Musha'))
$ErrorActionPreference = 'Stop'

$Destination = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Destination)
if (Test-Path -LiteralPath $Destination) {
    throw 'Installation directory already exists. Existing installations are never overwritten.'
}
$parent = Split-Path -Parent $Destination
$null = [IO.Directory]::CreateDirectory($parent)
$lanHttps = $false
if (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'caddy\caddy.exe')) {
    $answer = Read-Host 'Let staff devices on the clinic network connect over HTTPS? [Y/n]'
    $lanHttps = $answer -notmatch '^[nN]'
}
$staging = Join-Path $parent ('.easy-hms-musha-install-' + [guid]::NewGuid())
$null = [IO.Directory]::CreateDirectory($staging)

try {
    $items = @('clinic.exe', 'public', 'start.ps1', 'LAN-DEPLOYMENT.md')
    if ($lanHttps) { $items += 'caddy' }
    foreach ($item in $items) {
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
        if ($lanHttps) {
            Write-Host 'Choose the name staff devices will use to reach this host.'
            & .\clinic.exe lan:configure --port=443
            if ($LASTEXITCODE -ne 0) { throw 'Could not configure LAN HTTPS.' }
            $origin = (Get-Content -LiteralPath .env | Where-Object { $_ -like 'APP_URL=*' } | Select-Object -First 1).Substring(8)
        }
    } finally {
        $env:DATABASE_URL = $previousDatabase
        $env:APP_KEY = $previousAppKey
        Pop-Location
    }

    [IO.Directory]::Move($staging, $Destination)
    Write-Host "Installed to: $Destination"
    Write-Host ('Start the clinic: & "' + (Join-Path $Destination 'start.ps1') + '"')
    if ($lanHttps) {
        Write-Host "Then sign in at $origin/login."
        Write-Host 'Before staff devices connect, install the clinic certificate on them; see "Trust the clinic certificate" in LAN-DEPLOYMENT.md.'
        Write-Host 'Allow inbound HTTPS from the clinic network only. From an administrator PowerShell:'
        Write-Host ('  New-NetFirewallRule -DisplayName "Easy HMS Musha HTTPS" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 443 -Profile Private -Program "' + (Join-Path $Destination 'caddy\caddy.exe') + '"')
    } else {
        Write-Host 'Then sign in at http://127.0.0.1:8000/login.'
    }
} finally {
    if (Test-Path -LiteralPath $staging) { Remove-Item -LiteralPath $staging -Recurse -Force }
}
