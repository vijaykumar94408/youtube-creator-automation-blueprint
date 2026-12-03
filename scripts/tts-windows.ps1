<#
.SYNOPSIS
  Offline narration with the built-in Windows (SAPI) voices, plus word timings for captions.

.DESCRIPTION
  Reads a JSON request file:
    { "voice": "Microsoft Zira Desktop", "rate": 0,
      "items": [ { "id": "hook", "text": "..." } ] }
  For every item writes <OutDir>\<id>.wav and <OutDir>\<id>.words.json
  ({ endMarkMs, words: [{ text, startMs, charPos, charLen }] }). Positions are in SAPI's own time
  base; the caller rescales them with endMarkMs vs. the real WAV duration (see src/audio/wordTimings.ts).
  Prints a JSON summary on stdout. No network access, no installs.

.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts\tts-windows.ps1 -ListVoices
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts\tts-windows.ps1 -RequestFile req.json -OutDir out
#>
param(
  [string]$RequestFile,
  [string]$OutDir,
  [switch]$ListVoices
)
$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Speech
if (-not ('CreatorTts.Helper' -as [type])) {
  Add-Type -ReferencedAssemblies System.Speech -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Speech.Synthesis;

namespace CreatorTts {
  public class Word {
    public string text { get; set; }
    public long startMs { get; set; }
    public int charPos { get; set; }
    public int charLen { get; set; }
  }

  public class Result {
    public List<Word> words { get; set; }
    // AudioPosition reported for a bookmark placed after the last word (same time base as startMs).
    public long endMarkMs { get; set; }
  }

  public static class Helper {
    // C# handler: SpeakProgress may fire on a worker thread, which PowerShell script blocks cannot handle.
    // Output uses the voice's NATIVE format on purpose: SAPI computes AudioPosition from the native
    // sample rate, so forcing e.g. 48 kHz makes word timings wrong by 48000/22050. Resample later with FFmpeg.
    // Reported positions are scaled by a voice-dependent factor (measured ~1.37 for Zira); the caller
    // calibrates with endMarkMs against the real WAV duration.
    public static Result Speak(string voice, int rate, string text, string wavPath) {
      var words = new List<Word>();
      long endMark = -1;
      using (var s = new SpeechSynthesizer()) {
        if (!String.IsNullOrEmpty(voice)) s.SelectVoice(voice);
        s.Rate = rate;
        s.SetOutputToWaveFile(wavPath);
        s.SpeakProgress += (o, e) => {
          lock (words) {
            words.Add(new Word { text = e.Text, startMs = (long)e.AudioPosition.TotalMilliseconds, charPos = e.CharacterPosition, charLen = e.CharacterCount });
          }
        };
        s.BookmarkReached += (o, e) => { if (e.Bookmark == "end") endMark = (long)e.AudioPosition.TotalMilliseconds; };
        var prompt = new PromptBuilder();
        prompt.AppendText(text);
        prompt.AppendBookmark("end");
        s.Speak(prompt);
        s.SetOutputToNull();
      }
      return new Result { words = words, endMarkMs = endMark };
    }
  }
}
'@
}

if ($ListVoices) {
  $s = New-Object System.Speech.Synthesis.SpeechSynthesizer
  $voices = $s.GetInstalledVoices() | Where-Object Enabled | ForEach-Object {
    [pscustomobject]@{ name = $_.VoiceInfo.Name; culture = $_.VoiceInfo.Culture.Name; gender = "$($_.VoiceInfo.Gender)" }
  }
  $s.Dispose()
  ConvertTo-Json -InputObject @($voices) -Compress
  exit 0
}

if (-not $RequestFile -or -not $OutDir) { throw 'Use -RequestFile <json> -OutDir <folder>, or -ListVoices.' }
$req = Get-Content -Raw -Encoding UTF8 -Path $RequestFile | ConvertFrom-Json
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$rate = if ($null -ne $req.rate) { [int]$req.rate } else { 0 }

$results = foreach ($item in $req.items) {
  $wav = Join-Path $OutDir "$($item.id).wav"
  $r = [CreatorTts.Helper]::Speak([string]$req.voice, $rate, [string]$item.text, $wav)
  $wordsFile = Join-Path $OutDir "$($item.id).words.json"
  $payload = [pscustomobject]@{ endMarkMs = $r.endMarkMs; words = @($r.words | Sort-Object startMs) }
  $json = ConvertTo-Json -InputObject $payload -Compress -Depth 4
  [System.IO.File]::WriteAllText($wordsFile, $json, (New-Object System.Text.UTF8Encoding($false)))
  [pscustomobject]@{ id = $item.id; wav = $wav; words = $wordsFile; wordCount = $r.words.Count; endMarkMs = $r.endMarkMs }
}
ConvertTo-Json -InputObject @($results) -Compress
