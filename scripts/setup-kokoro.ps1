<#
.SYNOPSIS
  Install the Kokoro-82M English voice engine as an isolated tool in tools\kokoro (git-ignored). See D-053.

.DESCRIPTION
  - kokoro-js 1.2.1 (Apache-2.0) and its dependencies go into tools\kokoro\node_modules, separate from the
    main project. kokoro-js pulls in @huggingface/transformers -> sharp, which has open advisories in its
    image decoding (libvips). This tool only turns text into audio and never decodes images, and the main
    package never imports it.
  - The model (onnx-community/Kokoro-82M-v1.0-ONNX, about 90 MB, Apache-2.0) downloads on first use.
  - A short test sentence is spoken at the end to confirm it works (the first run takes about 1-2 minutes).

.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts\setup-kokoro.ps1
#>
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$dir = Join-Path $root 'tools\kokoro'
New-Item -ItemType Directory -Force -Path $dir | Out-Null

$pkg = @{ name = 'creator-kokoro-tool'; private = $true; type = 'module'; dependencies = @{ 'kokoro-js' = '1.2.1' } } | ConvertTo-Json
[System.IO.File]::WriteAllText((Join-Path $dir 'package.json'), $pkg, (New-Object System.Text.UTF8Encoding($false)))
Copy-Item (Join-Path $PSScriptRoot 'kokoro-runner.mjs') (Join-Path $dir 'kokoro-runner.mjs') -Force

Push-Location $dir
try {
  & npm.cmd install --no-fund --no-audit
  if ($LASTEXITCODE -ne 0) { throw 'npm install failed' }
  $req = Join-Path $dir 'selftest.json'
  [System.IO.File]::WriteAllText($req, '{"voice":"af_heart","speed":1,"items":[{"id":"selftest","text":"Kokoro is ready."}]}', (New-Object System.Text.UTF8Encoding($false)))
  & node kokoro-runner.mjs $req (Join-Path $dir 'selftest-out')
  if ($LASTEXITCODE -ne 0) { throw 'Kokoro self-test failed' }
  Write-Host "`nKokoro ready: $dir"
} finally {
  Pop-Location
}
