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

- [ ] TODO: video plays; audio is clear and the background bed is not distracting
- [ ] TODO: captions are readable and match what is spoken
- [ ] TODO: on-screen text and captions sit clear of the YouTube Shorts buttons/title area
- [ ] TODO: title/description are accurate and not misleading
- [ ] TODO: synthetic-voice disclosure decision confirmed (currently: containsSyntheticMedia = true, also stated in description)
- [ ] TODO: confirm you accept Microsoft's terms for using the built-in Windows voice in published video (then set `narration.permissionConfirmed` to true in `rights-manifest.json`)

When all are confirmed, fill `review` in `rights-manifest.json` (reviewer, reviewedOn, all checks true), replace the TODO markers above, and run:
`npm run creator -- validate pilot-short-01 --stage publish`

Reviewer: TODO
Date: TODO
