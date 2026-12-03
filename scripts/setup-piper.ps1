<#
.SYNOPSIS
  Download Piper (Windows build, MIT) and the approved Telugu voices into tools\piper (git-ignored).

.DESCRIPTION
  Voices (D-046):
    - te_IN-padmavathi-medium (female)
    - te_IN-venkatesh-medium (male)
  Both are CC BY 4.0, dataset AI4Bharat IndicVoices-R. Using them in a video requires the credit line in
  the YouTube description; the build and the upload check this automatically.
  Total download: about 140 MB. Safe to re-run: files that already exist are skipped.

.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts\setup-piper.ps1
#>
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$root = Split-Path -Parent $PSScriptRoot
$dir = Join-Path $root 'tools\piper'
New-Item -ItemType Directory -Force -Path (Join-Path $dir 'voices') | Out-Null

$exe = Join-Path $dir 'piper\piper.exe'
if (-not (Test-Path $exe)) {
  $zip = Join-Path $dir 'piper_windows_amd64.zip'
  Write-Host 'Downloading Piper 2023.11.14-2 (Windows, MIT)...'
  Invoke-WebRequest 'https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_windows_amd64.zip' -OutFile $zip
  Expand-Archive $zip -DestinationPath $dir -Force
}

$base = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/te/te_IN'
foreach ($v in 'padmavathi', 'venkatesh') {
  $name = "te_IN-$v-medium"
  $files = @(
    @{ src = "$base/$v/medium/$name.onnx"; dst = "$name.onnx" },
    @{ src = "$base/$v/medium/$name.onnx.json"; dst = "$name.onnx.json" },
    @{ src = "$base/$v/medium/MODEL_CARD"; dst = "$name.MODEL_CARD.txt" }
  )
  foreach ($f in $files) {
    $out = Join-Path $dir "voices\$($f.dst)"
    if (-not (Test-Path $out)) {
      Write-Host "Downloading $($f.dst)..."
      Invoke-WebRequest $f.src -OutFile $out
    }
  }
  $card = Get-Content (Join-Path $dir "voices\$name.MODEL_CARD.txt") -Raw
  if ($card -notmatch 'CC-BY-4\.0') { throw "Licence of $name is no longer CC-BY-4.0. Stop and review before use." }
}
Write-Host "Piper ready: $exe"
