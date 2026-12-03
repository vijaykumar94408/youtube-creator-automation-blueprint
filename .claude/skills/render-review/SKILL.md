---
name: render-review
description: Review a content package and its render against the quality gate (files, rights, human review, ffprobe media checks, caption timing) before upload.
---

# Render review

Status: **available (Phase 2).**

- `npm run creator -- validate <content-id> --stage publish` — the full pre-upload gate:
  - files: no TODOs left; narration, captions, render (and thumbnail for long-form) present;
  - media (ffprobe): H.264, yuv420p, correct size (1080×1920 Short / 1920×1080 long), frame rate, AAC 48 kHz;
  - captions: SRT parses, cues numbered, no overlaps, nothing after the video ends;
  - rights: every asset allows commercial use; narration permission confirmed;
  - human review complete in `rights-manifest.json`; sample packages always blocked.
- `render/auto-checks.json` (written by `build-short`) also records loudness: target −14 LUFS ±1, true peak ≤ −1 dBTP.

Use the `media-qa` subagent for a second opinion. Reject anything listed under "Quality gate" in `docs/SECURITY_AND_APPROVAL.md`. Only the owner may tick the human-review items.
