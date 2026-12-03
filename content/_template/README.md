# Content package template

Create packages with the CLI (it writes these files from `src/core/templates.ts` and never overwrites):

```powershell
npm run creator -- new <content-id> --format short   # or --format long
npm run creator -- validate <content-id>              # draft check
npm run creator -- validate <content-id> --stage publish   # full pre-upload gate
```

Each package lives in `content/projects/<content-id>/`.

| File | Needed for | Checked by |
|---|---|---|
| `brief.md`, `research.md`, `script.md` | draft | exist; no TODO at publish |
| `storyboard.json` | draft | `src/core/schemas/storyboard.ts` |
| `metadata.json` | draft | `src/core/schemas/metadata.ts` |
| `rights-manifest.json` | draft | `src/core/schemas/rights.ts` |
| `qa-report.md` | publish | exists, no TODO |
| `narration.wav` (or .mp3/.m4a/.flac) | publish | exists (unless narration method is `none`) |
| `captions.srt` | publish | exists, not empty |
| `render/short.mp4` or `render/long.mp4` | publish | exists |
| `render/thumbnail.png` | publish (long-form) | exists |

`render/` and `audio/` folders are git-ignored, so media does not travel through Git. Example: `content/projects/sample-pilot-short/` (a sample; it can never be published).
