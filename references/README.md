# References (D-069, D-071)

Put anything you want the system to learn from directly in this folder:

| Kind | Files | What is read |
|---|---|---|
| Video, screen recording | `.mp4 .mov .mkv .webm .m4v` | scene-change frames, speech (Whisper), on-screen text (OCR), tools and demos |
| Audio | `.mp3 .wav .m4a .ogg .flac .aac .opus` | speech (Whisper) |
| Screenshot, picture | `.png .jpg .jpeg .webp .bmp` | on-screen text (OCR) |
| PDF | `.pdf` | the text layer; scanned pages are OCR'd (60 pages max) |
| Notes | `.md .txt` | the text |
| Links | one per line in `links.txt` | web pages: the page text, read once. YouTube: only the title and channel (official oEmbed); the video is never downloaded. Instagram: not read, so save a screen recording here instead |

Then run one of these:

```powershell
npm.cmd run creator -- refs-analyse     # analyse every new or changed source once
npm.cmd run creator -- refs-watch       # keep watching this folder and links.txt; Ctrl+C stops
npm.cmd run creator -- refs-list        # see which sources have a current report
```

Each source gets `reports/<name>/report.md`, with a location for every finding (a time, page or line). It lists:
- tools;
- prices and free-tier lines;
- integrations (API, MCP, plugins, agents);
- prompts and settings;
- risks (copyright, licence, platform policy);
- steps;
- commands and links.

Video reports also cover pacing, a timeline with frames and the full transcript.

Then ask Claude "learn from my references" (skill `knowledge-loop`). Claude checks each report and writes the **Expert notes**. It researches newer or free alternatives and records the results in the knowledge base (`knowledge/`). It proposes at most one improvement at a time. Anything that costs money, needs an account or publishes something waits for your yes.

First time on a new computer: `powershell -ExecutionPolicy Bypass -File scripts\setup-video-analysis.ps1`. It is free and uses no account or GPU, about 1.1 GB.

**Rules:**
- References are for learning only. Never reuse their frames, audio, music, script, pictures or text in our work (D-058).
- Never download other people's videos. Save your own screen recording or just paste the link.
- Videos, audio, pictures, PDFs, frames and the working files stay on this computer (git-ignored). Only `report.md`, transcripts, your `.md`/`.txt` notes and `links.txt` are committed. The reports quote the text they found, so do not put private documents here if you do not want their text in Git.
