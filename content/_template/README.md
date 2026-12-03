# Content package template

Create one folder per video under `content/projects/<content-id>/`.

Required files:
- `brief.md`
- `research.md`
- `script.md`
- `storyboard.json`
- `metadata.json`
- `rights-manifest.json`
- `narration.wav` (or source recording)
- `captions.srt`
- `qa-report.md`
- `render/short.mp4` and/or `render/long.mp4`
- `render/thumbnail.png` (where applicable)

The implementation phase should validate these against schemas and reject publication when rights, metadata, caption or QA fields are missing.
