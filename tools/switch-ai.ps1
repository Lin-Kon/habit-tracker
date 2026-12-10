param(
    [string]$Model = ""
)

$repoRoot = Split-Path -Parent $PSScriptRoot
$envFile = Join-Path $repoRoot ".env"
if (Test-Path $envFile) {
    Get-Content $envFile | ForEach-Object {
        $line = $_.Trim()
        if (-not $line -or $line.StartsWith("#")) { return }
        $idx = $line.IndexOf("=")
        if ($idx -lt 1) { return }
        $k = $line.Substring(0, $idx).Trim()
        $v = $line.Substring($idx + 1).Trim().Trim('"').Trim("'")
        if ($v -and -not (Get-Item "Env:$k" -ErrorAction SilentlyContinue)) {
            Set-Item "Env:$k" $v
        }
    }
}

$llamaExe = $env:LLAMA_SERVER_PATH
if (-not $llamaExe) {
    $cmd = Get-Command "llama-server" -ErrorAction SilentlyContinue
    if ($cmd) { $llamaExe = $cmd.Source }
}
if (-not $llamaExe -or -not (Test-Path $llamaExe)) {
    Write-Host "llama-server not found. Add it to PATH or copy .env.example to .env and set LLAMA_SERVER_PATH." -ForegroundColor Red
    exit 1
}

$modelsDir = $env:AI_MODELS_DIR
if (-not $modelsDir) {
    $localModels = Join-Path $repoRoot "models"
    if (Test-Path $localModels) { $modelsDir = $localModels }
    else { $modelsDir = Join-Path $HOME "AI-Models" }
}

$files = Get-ChildItem -Path $modelsDir -Filter "*.gguf" -ErrorAction SilentlyContinue | Sort-Object Name
if (-not $files -or $files.Count -eq 0) {
    Write-Host "No .gguf models found in '$modelsDir'. Set AI_MODELS_DIR in .env or place .gguf files in ./models." -ForegroundColor Red
    exit 1
}

$chosen = $null
if ($Model) {
    $chosen = $files | Where-Object { $_.Name -like "*$Model*" } | Select-Object -First 1
}

if (-not $chosen) {
    Write-Host "`nAvailable Local AI Models in ${modelsDir}:" -ForegroundColor Cyan
    for ($i = 0; $i -lt $files.Count; $i++) {
        $sizeGB = [math]::Round($files[$i].Length / 1GB, 2)
        Write-Host ("  [{0}] {1} ({2} GB)" -f ($i + 1), $files[$i].Name, $sizeGB)
    }
    $pick = Read-Host "`nEnter model number to start (1-$($files.Count))"
    $idx = 0
    if ([int]::TryParse($pick, [ref]$idx) -and $idx -ge 1 -and $idx -le $files.Count) {
        $chosen = $files[$idx - 1]
    } else {
        Write-Host "Invalid selection." -ForegroundColor Red
        exit 1
    }
}

$aiHost = if ($env:AI_HOST) { $env:AI_HOST } else { "127.0.0.1" }
$aiPort = if ($env:AI_PORT) { $env:AI_PORT } else { "8080" }
$aiCtx  = if ($env:AI_CTX)  { $env:AI_CTX }  else { "4096" }

Get-Process -Name "llama-server" -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Milliseconds 400

Write-Host "Starting local AI ($($chosen.Name)) on http://${aiHost}:${aiPort} ..." -ForegroundColor Green
& $llamaExe -m $chosen.FullName --host $aiHost --port $aiPort -c $aiCtx
