---
name: render-review
description: Review a content package and its render against the quality gate (files, rights, human review now; dimensions, codecs, captions timing from Phase 2) before upload.
---

# Render review

Status: **partly available.** The file/metadata/rights gate exists now; media probing arrives in Phase 2.

Available now:
- `npm run creator -- validate <content-id> --stage publish` — the full pre-upload gate: no TODOs left, narration/captions/render present, every asset allows commercial use, human review complete, sample packages blocked.

Phase 2 adds ffprobe checks (1080×1920 or 1920×1080, H.264 + AAC, duration) and SRT timing checks. Use the `media-qa` subagent for a second opinion. Reject anything listed under "Quality gate" in `docs/SECURITY_AND_APPROVAL.md`.
