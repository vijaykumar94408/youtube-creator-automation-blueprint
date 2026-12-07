---
name: create-short
description: Produce a vertical 9:16 YouTube Short (1080x1920 MP4, SRT and burned-in captions) from a validated content package.
---

# Create a Short

Status: **available (Phase 2).** Local render only — nothing is uploaded.

1. The package must pass `npm run creator -- validate <content-id>` and have `format: "short"`.
2. Optional quick look (540×960, about 2 minutes): `npm run creator -- build-short <content-id> --preview`
3. Final render (1080×1920, about 1.5 minutes for a 27 s Short on the 8 GB laptop):
   `npm run creator -- build-short <content-id>`
   Options: `--voice <id>` (default: by language, D-067; list with `npm run creator -- voices`), `--rate -10..10` (default: storyboard `voiceRate`, else +2 = about 15% faster, D-072), `--concurrency 1-2` (D-015).
   Pace and effects (D-072):
   - Shots are planned automatically: a new shot at least every 2.6 s, cut on a spoken word. When a scene has too few pictures, the planner adds a "punch-in" cut (closer framing of the same picture). More real pictures (`moreImages`) still look better than punch-ins, so give long scenes 2-3 pictures.
   - Narration clips are trimmed of engine silence, and scenes are separated by about 0.26 s, so the voice flows without lag.
   - `spotlight: { "word": "...", "x": 50, "y": 45 }` on the reveal scene: zoom and darker edges for 1.2 s, starting on that spoken word. At most 2 per Short. Set x/y (% of the frame) on the subject of the picture showing at that moment (check `render/timeline.json` shots).
   - The build prints `Pace: N shots, average, longest` and stores it in `auto-checks.json`.
   - Step bar for how-to/list Shorts (D-073): top-level `"steps": ["Setup", "Tools", "Edit"]` (2-5 labels, 14 characters max) and `"step": 1` on the scenes that explain each step. Use it only when the script really is a list of steps.
   - The build prints where each spotlight lands (picture and time). Voice timing can shift a little between renders, so check that the focus point is on the subject of that picture.
4. What it does: Windows voice per scene with calibrated word timings → timeline sized to the real narration → `captions.srt` + burned-in captions with the spoken word highlighted → generated sound bed → Remotion frames → FFmpeg mix (compression + two-pass loudness to −14 LUFS) and mux → poster → automated checks.
5. Outputs (git-ignored): `render/short.mp4`, `render/poster.png`, `render/timeline.json`, `render/auto-checks.json`, `narration.wav`, `audio/`. `captions.srt` is committed.
6. If automated checks fail, the command exits with code 1 and lists the problems. Fix them; do not hand the video over.
7. Fill the automated section of `qa-report.md`, then hand over to the owner for the human review items. Never mark human review items yourself.

Notes: the scene `visual` field is descriptive only — the current template renders `onScreenText` as kinetic text on an animated gradient. Use `npm run studio` to preview compositions in Remotion Studio.
