$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath $PSScriptRoot
$caddy = $null
try {
    if (Test-Path -LiteralPath 'Caddyfile') {
        $storage = Join-Path $PSScriptRoot 'storage'
        $previous = @{ XDG_DATA_HOME = $env:XDG_DATA_HOME; XDG_CONFIG_HOME = $env:XDG_CONFIG_HOME }
        try {
            $env:XDG_DATA_HOME = $storage
            $env:XDG_CONFIG_HOME = $storage
            $caddy = Start-Process -FilePath (Join-Path $PSScriptRoot 'caddy\caddy.exe') -ArgumentList 'run', '--config', 'Caddyfile', '--adapter', 'caddyfile' -NoNewWindow -PassThru
        } finally {
            $env:XDG_DATA_HOME = $previous.XDG_DATA_HOME
            $env:XDG_CONFIG_HOME = $previous.XDG_CONFIG_HOME
        }
        Start-Sleep -Seconds 2
        if ($caddy.HasExited) { throw 'The HTTPS proxy stopped. Check that its port is free.' }
        $origin = (Get-Content -LiteralPath .env | Where-Object { $_ -like 'APP_URL=*' } | Select-Object -First 1).Substring(8)
        Write-Host "Easy HMS Musha is starting at $origin"
        Write-Host ('Staff devices must trust ' + (Join-Path $storage 'caddy\pki\authorities\local\root.crt'))
    }
    & .\clinic.exe serve
    if ($LASTEXITCODE -ne 0) { throw "Easy HMS Musha exited with code $LASTEXITCODE." }
} finally {
    if ($caddy -and -not $caddy.HasExited) { Stop-Process -Id $caddy.Id -Force }
    Pop-Location
}
