<#
.SYNOPSIS
  Offline narration with the modern Windows (OneCore / WinRT) voices — e.g. Hindi Kalpana/Hemant,
  Indian English Heera/Ravi — plus real word timings for captions.

.DESCRIPTION
  Same request/response format as scripts/tts-windows.ps1:
    request  { "voice": "Microsoft Kalpana", "rate": 0, "items": [ { "id": "hook", "text": "..." } ] }
    output   <OutDir>\<id>.wav and <OutDir>\<id>.words.json ({ endMarkMs: -1, words: [{ text, startMs, charPos, charLen }] })
  WinRT word boundaries are already in real time, so endMarkMs is -1 (no calibration needed).
  "rate" -10..10 maps to SpeakingRate 0.5..2.0 (0 = normal).
  Text is read from the UTF-8 request file, so Hindi/Telugu script is safe. No network, no installs.

.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts\tts-onecore.ps1 -ListVoices
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts\tts-onecore.ps1 -RequestFile req.json -OutDir out
#>
param(
  [string]$RequestFile,
  [string]$OutDir,
  [switch]$ListVoices
)
$ErrorActionPreference = 'Stop'

[void][Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType = WindowsRuntime]
[void][Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType = WindowsRuntime]
Add-Type -AssemblyName System.Runtime.WindowsRuntime

$asTaskGeneric = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
} | Select-Object -First 1
function Wait-Op($op, [type]$resultType) {
  $task = $asTaskGeneric.MakeGenericMethod($resultType).Invoke($null, @($op))
  $task.Wait()
  $task.Result
}

$all = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices

if ($ListVoices) {
  $voices = $all | ForEach-Object { [pscustomobject]@{ name = $_.DisplayName; culture = $_.Language; gender = "$($_.Gender)" } }
  ConvertTo-Json -InputObject @($voices) -Compress
  exit 0
}

if (-not $RequestFile -or -not $OutDir) { throw 'Use -RequestFile <json> -OutDir <folder>, or -ListVoices.' }
$req = [System.IO.File]::ReadAllText($RequestFile, [System.Text.Encoding]::UTF8) | ConvertFrom-Json
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

$voice = $all | Where-Object { $_.DisplayName -eq [string]$req.voice } | Select-Object -First 1
if (-not $voice) { throw "Voice '$($req.voice)' is not installed. Installed: $(($all | ForEach-Object DisplayName) -join ', ')" }

$synth = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
$synth.Voice = $voice
$synth.Options.IncludeWordBoundaryMetadata = $true
$rate = if ($null -ne $req.rate) { [double]$req.rate } else { 0 }
$synth.Options.SpeakingRate = [math]::Pow(2, $rate / 10)  # -10 -> 0.5x, 0 -> 1x, 10 -> 2x
$utf8 = New-Object System.Text.UTF8Encoding($false)

$results = foreach ($item in $req.items) {
  $text = [string]$item.text
  $stream = Wait-Op ($synth.SynthesizeTextToStreamAsync($text)) ([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
  $size = [uint32]$stream.Size
  $reader = New-Object Windows.Storage.Streams.DataReader($stream.GetInputStreamAt(0))
  [void](Wait-Op ($reader.LoadAsync($size)) ([uint32]))
  $bytes = New-Object byte[] $size
  $reader.ReadBytes($bytes)
  $wav = Join-Path $OutDir "$($item.id).wav"
  [System.IO.File]::WriteAllBytes($wav, $bytes)

  $words = New-Object System.Collections.Generic.List[object]
  foreach ($track in $stream.TimedMetadataTracks) {
    if ($track.Id -ne 'SpeechWord' -and $track.Cues.Count -gt 0 -and $track.Cues[0].GetType().Name -ne 'SpeechCue') { continue }
    foreach ($cue in $track.Cues) {
      $start = if ($null -ne $cue.StartPositionInInput) { [int]$cue.StartPositionInInput } else { -1 }
      $end = if ($null -ne $cue.EndPositionInInput) { [int]$cue.EndPositionInInput } else { -1 }
      $words.Add([pscustomobject]@{ text = $cue.Text; startMs = [long]$cue.StartTime.TotalMilliseconds; charPos = $start; charLen = $(if ($end -ge $start -and $start -ge 0) { $end - $start + 1 } else { 0 }) })
    }
  }
  $stream.Dispose()
  $payload = [pscustomobject]@{ endMarkMs = -1; words = @($words | Sort-Object startMs) }
  [System.IO.File]::WriteAllText((Join-Path $OutDir "$($item.id).words.json"), (ConvertTo-Json -InputObject $payload -Compress -Depth 4), $utf8)
  [pscustomobject]@{ id = $item.id; wav = $wav; wordCount = $words.Count }
}
ConvertTo-Json -InputObject @($results) -Compress
