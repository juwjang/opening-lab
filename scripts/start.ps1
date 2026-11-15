$ErrorActionPreference = 'Stop'
$projectDir = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $projectDir
if (-not (Get-Command node -ErrorAction SilentlyContinue) -or -not (Get-Command npm -ErrorAction SilentlyContinue)) {
  throw 'Node.js가 필요합니다. Node.js 설치 후 다시 실행해 주세요.'
}
$nodeVersionText = (& node --version).Trim().TrimStart('v')
try { $nodeVersion = [version]$nodeVersionText } catch { throw 'Node.js 버전을 확인할 수 없습니다.' }
if ($nodeVersion -lt [version]'22.12') { throw 'Node.js 22.12 이상 버전이 필요합니다.' }
if (-not (Test-Path -LiteralPath (Join-Path $projectDir 'node_modules\vite'))) {
  throw '처음 실행할 때 프로젝트 폴더에서 npm install을 실행해 주세요.'
}
& npm run build
if ($LASTEXITCODE -ne 0) { throw '앱 빌드에 실패했습니다.' }
$url = 'http://127.0.0.1:5173/'
$healthy = $false
try { $healthy = (Invoke-WebRequest -Uri ($url + '__health') -UseBasicParsing -TimeoutSec 2).Content -eq 'opening-lab-local' } catch { }
if (-not $healthy) {
  $server = Start-Process -FilePath (Get-Command node).Source -ArgumentList @('scripts/serve-dist.mjs') -WorkingDirectory $projectDir -WindowStyle Hidden -PassThru
  for ($attempt = 0; $attempt -lt 30 -and -not $healthy; $attempt++) {
    Start-Sleep -Milliseconds 200
    try { $healthy = (Invoke-WebRequest -Uri ($url + '__health') -UseBasicParsing -TimeoutSec 1).Content -eq 'opening-lab-local' } catch { }
    if ($server.HasExited -and -not $healthy) { throw '로컬 서버를 시작하지 못했습니다. 5173 포트가 사용 중인지 확인해 주세요.' }
  }
}
if (-not $healthy) { throw '로컬 서버에 연결하지 못했습니다.' }
Start-Process $url
