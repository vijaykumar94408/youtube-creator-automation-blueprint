# QA report — r2-te-two-minute-rule

Final render: `render/short.mp4` (git-ignored; rebuild with `npm run creator -- build-short r2-te-two-minute-rule --voice piper:te_IN-padmavathi-medium`).

## Automated checks
See `render/auto-checks.json`.

## Human review (owner, before any upload)

- [ ] Video plays; voice is clear; music is quiet under the voice; no "shh" or "ting" sounds
- [ ] Captions are readable and match what is spoken
- [ ] Facts match the sources in research.md
- [ ] Title and description are accurate and not misleading
- [ ] Safe for all ages; nothing copied
- [ ] Every real photo shows what the narration says; the AI pictures have no wrong or strange details
- [ ] AI disclosure kept (containsSyntheticMedia = true; description says which pictures are AI)
