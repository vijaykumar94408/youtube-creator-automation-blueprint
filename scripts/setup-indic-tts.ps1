# Set up the Indic Parler-TTS voice (D-066) in tools\indic-tts (git-ignored).
# Needs: Python 3.11 (winget Python.Python.3.11) and HF_TOKEN in .env.local (docs/IMAGES_SETUP.md section 3),
# plus "Agree and access repository" on https://huggingface.co/ai4bharat/indic-parler-tts.
# Downloads about 3.8 GB once. The token is read from .env.local and never printed.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$base = Join-Path $root 'tools\indic-tts'
$venvPy = Join-Path $base 'venv\Scripts\python.exe'
New-Item -ItemType Directory -Force $base | Out-Null

if (-not (Test-Path $venvPy)) {
  $py = Join-Path $env:LOCALAPPDATA 'Programs\Python\Python311\python.exe'
  if (-not (Test-Path $py)) { throw 'Python 3.11 not found. Run: winget install --id Python.Python.3.11 --scope user' }
  & $py -m venv (Join-Path $base 'venv')
  & $venvPy -m pip install --quiet --upgrade pip
  & $venvPy -m pip install --quiet torch --index-url https://download.pytorch.org/whl/cpu
  & $venvPy -m pip install --quiet git+https://github.com/huggingface/parler-tts.git soundfile
}

$line = Get-Content (Join-Path $root '.env.local') | Where-Object { $_ -match '^\s*HF_TOKEN\s*=' } | Select-Object -First 1
if (-not $line) { throw 'HF_TOKEN is not set in .env.local. See docs/IMAGES_SETUP.md section 3.' }
$env:HF_TOKEN = ($line -split '=', 2)[1].Trim()

$code = @'
import json, os
from huggingface_hub import snapshot_download
base = os.environ["INDIC_BASE"]
snapshot_download("ai4bharat/indic-parler-tts", local_dir=os.path.join(base, "model"), token=os.environ["HF_TOKEN"])
with open(os.path.join(base, "model", "config.json"), encoding="utf-8") as f:
    name = json.load(f)["text_encoder"]["_name_or_path"]
snapshot_download(name, local_dir=os.path.join(base, "desc-tokenizer"), allow_patterns=["*.json", "*.model", "*.txt"])
print("downloaded model and description tokenizer:", name)
'@
$env:INDIC_BASE = $base
$code | & $venvPy -
$rc = $LASTEXITCODE
Remove-Item Env:HF_TOKEN
if ($rc -ne 0) { throw "Download failed (exit code $rc). See the error above." }
Write-Host 'Indic Parler-TTS is ready. Test: npm.cmd run creator -- voices'
