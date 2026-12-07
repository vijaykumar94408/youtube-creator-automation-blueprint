# Reference videos (D-069)

Put videos you want to learn from here (MP4, MOV, MKV, WEBM, M4V), directly in this folder. Then run one of these:

```powershell
npm.cmd run creator -- refs-analyse     # analyse every new or changed video once
npm.cmd run creator -- refs-watch       # keep watching this folder; Ctrl+C stops
npm.cmd run creator -- refs-list        # see which videos have a current report
```

Each video gets `reports/<name>/report.md`, which covers:
- a summary;
- pacing compared with our specs;
- tools, with explanations and examples;
- step-by-step demonstrations;
- commands, code and links;
- a timeline with frames;
- implementation requirements;
- the full transcript.

Then ask Claude: "analyse reference <name>". Claude checks the frames and writes the **Expert notes** section.

First time on a new computer: `powershell -ExecutionPolicy Bypass -File scripts\setup-video-analysis.ps1`. It is free and uses no account or GPU, about 1.1 GB.

**Rules:**
- Reference videos are for learning only. Never reuse their frames, audio, music, script or characters in our videos (D-058).
- The videos, frames and `analysis.json` stay on this computer (git-ignored). Only `report.md` and the transcripts are committed.
