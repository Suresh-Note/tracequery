param(
    [ValidateRange(1, 300)][int]$TimeoutSeconds = 90,
    [switch]$NoBrowser,
    [switch]$CheckBackend
)

$ErrorActionPreference = 'Stop'
$healthUrl = 'http://127.0.0.1:8002/api/health'
if ($CheckBackend) {
    $backend = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..\backend')).Path
    $latest = Get-ChildItem -LiteralPath $backend -Filter '*.py' -File -Recurse |
        Where-Object { $_.FullName -notmatch '\\(tests|evals|__pycache__)\\' } |
        Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1
    $required = ([DateTimeOffset]$latest.LastWriteTimeUtc).ToUnixTimeMilliseconds()
    # Give Uvicorn time to replace a worker after a source edit.
    for ($attempt = 0; $attempt -le 5; $attempt++) {
        if ($attempt -gt 0) { Start-Sleep -Seconds 1 }
        try {
            $response = Invoke-WebRequest $healthUrl -UseBasicParsing -TimeoutSec 2 -DisableKeepAlive
        } catch {
            if ($_.Exception.Response) {
                Write-Host 'Port 8002 is occupied and the health check failed.'
                exit 2
            }
            if ($attempt -eq 0) { exit 1 }
            continue
        }
        try {
            $health = $response.Content | ConvertFrom-Json
            $started = [long]($response.Headers['X-TraceQuery-Started'] | Select-Object -First 1)
        } catch {
            Write-Host 'Port 8002 returned an unexpected response.'
            exit 2
        }
        if ($health.status -ne 'ok' -or $health.service -ne 'TraceQuery') {
            Write-Host 'Port 8002 is in use by another service.'
            exit 2
        }
        if ($started -ge $required) { exit 0 }
        if ($attempt -eq 0) { Write-Host 'Waiting for the updated TraceQuery backend...' }
    }
    Write-Host 'The old TraceQuery backend is still on port 8002. Stop that backend and reopen start_tracequery.bat.'
    exit 2
}
$siteUrl = 'http://localhost:5174/'
$deadline = [DateTime]::UtcNow.AddSeconds($TimeoutSeconds)
do {
    $backendReady = $false
    $frontendReady = $false
    try {
        $health = Invoke-RestMethod $healthUrl -TimeoutSec 2
        $backendReady = $health.status -eq 'ok' -and $health.service -eq 'TraceQuery'
    } catch { }
    try {
        $page = Invoke-WebRequest $siteUrl -UseBasicParsing -TimeoutSec 2
        $frontendReady = $page.StatusCode -eq 200 -and $page.Content -match '/@vite/client' -and $page.Content -match '<title>TraceQuery'
    } catch { }
    $proxyReady = $false
    if ($backendReady -and $frontendReady) {
        try {
            $proxyHealth = Invoke-RestMethod "${siteUrl}api/health" -TimeoutSec 2
            $proxyReady = $proxyHealth.status -eq 'ok' -and $proxyHealth.service -eq 'TraceQuery'
        } catch { }
    }
    if ($proxyReady) {
        if (-not $NoBrowser) {
            try {
                Start-Process ("${siteUrl}import")
            } catch {
                Write-Host "Servers are ready, but Windows could not open the browser. Open $siteUrl manually."
                exit 1
            }
        }
        Write-Host "Application ready: ${siteUrl}import"
        exit 0
    }
    Start-Sleep -Seconds 1
} while ([DateTime]::UtcNow -lt $deadline)

Write-Host "Startup timed out. Backend ready: $backendReady; frontend ready: $frontendReady; API proxy ready: $proxyReady."
Write-Host 'Check the server windows for startup errors, missing packages, or ports already in use.'
exit 1
