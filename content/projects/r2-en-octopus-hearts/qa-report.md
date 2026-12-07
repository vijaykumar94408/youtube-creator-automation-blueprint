# QA report — r2-en-octopus-hearts

Final render: `render/short.mp4` (git-ignored; rebuild with `npm run creator -- build-short r2-en-octopus-hearts --voice kokoro:am_michael`).

## Automated checks
See `render/auto-checks.json`.

## Human review (owner, before any upload)

- [x] Video plays; voice is clear; music is quiet under the voice
- [x] Captions are readable and match what is spoken
- [x] Facts match the sources in research.md
- [x] Title and description are accurate and not misleading
- [x] Safe for all ages; nothing copied
- [x] Every octopus photo really shows an octopus; the AI picture has no wrong details
- [x] Synthetic-voice disclosure kept (containsSyntheticMedia = true)

Octopus v2: owner asked to remove the "shh" whoosh, then the "ting" blip; after both were removed: "Sound OK now". Real photos checked by Claude (exact Pixabay ids); AI pictures disclosed in the description and containsSyntheticMedia = true.

Reviewer: Channel owner (LEARNwithVIAN), confirmed in Claude Code session
Date: 2026-12-07
Target: privacy unlisted (owner choice)
