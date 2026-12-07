# Sets up the local video-analysis tools (D-069): a Python venv with faster-whisper (speech to text)
# and RapidOCR (on-screen text), plus the Whisper "base" and "small" models.
# Everything goes into the git-ignored tools\video-analysis folder. CPU only, no GPU, no account, no key.
#
# Run from the repository folder:
#   powershell -ExecutionPolicy Bypass -File scripts\setup-video-analysis.ps1
#
# Size: about 0.5 GB of Python packages + 0.6 GB of models.

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$dir = Join-Path $root 'tools\video-analysis'
$venv = Join-Path $dir 'venv'
$models = Join-Path $dir 'models'
$py = Join-Path $venv 'Scripts\python.exe'

New-Item -ItemType Directory -Force $dir, $models | Out-Null

if (-not (Test-Path $py)) {
  Write-Host 'Creating Python 3.11 venv...'
  & py -3.11 -m venv $venv
  if ($LASTEXITCODE -ne 0) { throw 'Could not create the venv. Install Python 3.11: winget install Python.Python.3.11' }
}

Write-Host 'Installing packages (pinned versions)...'
& $py -m pip install --disable-pip-version-check --quiet --upgrade pip
& $py -m pip install --disable-pip-version-check -r (Join-Path $PSScriptRoot 'video-analysis-requirements.txt')
if ($LASTEXITCODE -ne 0) { throw 'pip install failed (see the messages above).' }

Write-Host 'Downloading Whisper models (base, small) from Hugging Face (public, no token)...'
$env:HF_HUB_DISABLE_TELEMETRY = '1'
foreach ($m in 'base', 'small') {
  & $py -c "from faster_whisper import WhisperModel; WhisperModel('$m', device='cpu', compute_type='int8', download_root=r'$models'); print('model $m ready')"
  if ($LASTEXITCODE -ne 0) { throw "Whisper model '$m' download failed." }
}

Write-Host 'Self-test...'
& $py (Join-Path $PSScriptRoot 'video_analysis_worker.py') selftest
if ($LASTEXITCODE -ne 0) { throw 'Self-test failed.' }
Write-Host 'Video analysis tools ready. Put an MP4 in references\ and run: npm.cmd run creator -- refs-analyse'
