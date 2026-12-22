Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$runtime = Join-Path $PSScriptRoot '.runtime'
New-Item -ItemType Directory -Force -Path $runtime | Out-Null

function Test-DefineService($port, $path) {
    try {
        $response = Invoke-WebRequest "http://127.0.0.1:$port$path" -UseBasicParsing -TimeoutSec 8
        if ($port -eq 5173) { return $response.Content -match '/@vite/client' -and $response.Content -match 'Define' }
        $body = $response.Content | ConvertFrom-Json
        if ($body.status -ne 'ok') { return $false }
        switch ($port) {
            8000 { return [bool]$body.model }
            8001 { return [bool]$body.fast_model }
            8080 { return $body.service -eq 'defineai-backend' }
        }
    } catch { return $false }
}

function Start-DefineService($name, $port, $path, $folder, $binary, $arguments) {
    if (Test-DefineService $port $path) {
        Write-Host "$name already healthy on $port"
        return
    }
    if ([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port -contains $port) {
        # Vite may be optimizing its first dependency bundle during a second launch.
        foreach ($attempt in 1..2) {
            Start-Sleep -Seconds 1
            if (Test-DefineService $port $path) {
                Write-Host "$name already healthy on $port"
                return
            }
        }
        throw "$name needs port $port. Its current listener failed the health check at $path."
    }
    $log = Join-Path $runtime $name
    $process = Start-Process -FilePath $binary -ArgumentList $arguments -WorkingDirectory $folder -WindowStyle Hidden -PassThru -RedirectStandardOutput "$log.out.log" -RedirectStandardError "$log.err.log"
    $until = (Get-Date).AddSeconds(120)
    while ((Get-Date) -lt $until -and !$process.HasExited) {
        if (Test-DefineService $port $path) {
            Write-Host "$name ready on $port"
            return
        }
        Start-Sleep -Milliseconds 500
    }
    throw "$name failed to start on $port. See $log.err.log"
}

function Get-DefinePython($folder) {
    $exe = Join-Path $folder '.venv\Scripts\python.exe'
    $requirements = Join-Path $folder 'requirements.txt'
    $marker = Join-Path $folder '.venv\requirements.sha256'
    if (!(Test-Path $exe)) {
        & python -m venv (Join-Path $folder '.venv')
        if ($LASTEXITCODE) { throw "Could not create Python environment for $folder" }
    }
    $hash = (Get-FileHash $requirements).Hash
    if (!(Test-Path $marker) -or (Get-Content $marker -Raw).Trim() -ne $hash) {
        & $exe -m pip install --quiet --disable-pip-version-check -r $requirements | Out-Host
        if ($LASTEXITCODE) { throw "Could not install dependencies for $folder" }
        Set-Content $marker $hash
    }
    return $exe
}

foreach ($command in 'go','node','npm.cmd','python') {
    Get-Command $command -ErrorAction Stop | Out-Null
}
$ats = Join-Path $PSScriptRoot 'ai_resume_extractor'
$interview = Join-Path $PSScriptRoot 'Internt_vcfg\backend-python'
$web = Join-Path $PSScriptRoot 'Frontend'
$api = Join-Path $PSScriptRoot 'backend'
if (!(Test-Path (Join-Path $web 'node_modules\vite\bin\vite.js'))) {
    & npm.cmd ci --prefix $web
    if ($LASTEXITCODE) { throw 'Frontend dependency installation failed' }
}
$atsPython = Get-DefinePython $ats
$interviewPython = Get-DefinePython $interview
Start-DefineService ATS 8000 /api/health $ats $atsPython '-m uvicorn app:app --host 127.0.0.1 --port 8000'
Start-DefineService Interview 8001 /health $interview $interviewPython '-m uvicorn app.main:app --host 127.0.0.1 --port 8001'
$env:AI_ATS_URL = 'http://127.0.0.1:8000'
$env:INTERVIEW_AI_URL = 'http://127.0.0.1:8001'
$env:ADDR = '127.0.0.1:8080'
Start-DefineService Backend 8080 /api/health $api 'go.exe' 'run ./cmd/server'
$env:VITE_APPROVED_PREVIEW = 'false'
$env:VITE_API_TARGET = 'http://127.0.0.1:8080'
Start-DefineService Frontend 5173 / $web 'node.exe' 'node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5173 --strictPort'
Write-Host 'Define.ai is ready at http://127.0.0.1:5173'
