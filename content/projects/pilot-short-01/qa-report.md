# QA report — pilot-short-01

Final render: `render/short.mp4` (git-ignored; rebuild with `npm run creator -- build-short pilot-short-01`).

## Automated checks (2026-12-03, `render/auto-checks.json`) — PASS

- [x] 1080×1920, H.264, yuv420p (TV range, BT.709), 30 fps — ffprobe
- [x] AAC 48 kHz stereo — ffprobe
- [x] Duration 26.87 s (Shorts limit 180 s)
- [x] Loudness −14.0 LUFS integrated, true peak −1.5 dBTP (YouTube target)
- [x] `captions.srt`: 18 cues, numbered, no overlaps, none after the end of the video
- [x] Caption timing vs speech: every pause-to-speech onset in `narration.wav` (silencedetect) is within ~40 ms of a cue start
- [x] Rights manifest: every asset (code-generated background, Inter font under OFL, code-generated sound bed) allows commercial use
- [x] No factual claims (`research.md`)

## Human review — owner to complete before any upload

Watch `render/short.mp4` on Windows (with sound) and check:

- [x] Video plays; audio is clear and the background bed is not distracting (owner, 2026-12-03)
- [x] Captions are readable and match what is spoken (owner, 2026-12-03)
- [x] On-screen text and captions sit clear of the YouTube Shorts buttons/title area (owner, 2026-12-03)
- [x] Title/description are accurate and not misleading (owner, 2026-12-03)
- [x] Tips are correct, nothing copied, safe for all ages (owner, 2026-12-03)
- [x] Synthetic-voice disclosure kept: containsSyntheticMedia = true, also stated in the description (owner, 2026-12-03)
- [x] Owner accepts Microsoft's terms for using the built-in Zira voice in published video (2026-12-03)

All confirmed: `review` in `rights-manifest.json` is filled (reviewer, reviewedOn, all checks true). Check with:
`npm run creator -- validate pilot-short-01 --stage publish`

Reviewer: Channel owner (LEARNwithVIAN), confirmed in Claude Code session
Date: 2026-12-03
Target: YouTube channel LEARNwithVIAN (UCILCkgkKE0UvOCqHz_P2UMA), privacy unlisted (owner choice)
