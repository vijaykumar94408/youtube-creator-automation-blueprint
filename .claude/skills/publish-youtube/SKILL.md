---
name: publish-youtube
description: Upload a fully reviewed content package to YouTube through the creator-publisher MCP, after showing the exact preview and getting the owner's explicit approval.
---

# Publish to YouTube

Status: **built in Phase 3** (unlisted/private uploads only; public and scheduled release are disabled in code, D-031).
Owner setup: `docs/YOUTUBE_SETUP.md`. Never upload through a browser instead.

## Before anything

1. `npm run creator -- doctor` must show the OAuth client as configured (masked). If not, point the owner to `docs/YOUTUBE_SETUP.md` steps 1–5. **Never ask for the client secret or tokens in chat.**
2. Sign-in is done by the owner in a terminal: `npm run creator -- youtube-login`. Do not run it for them unless they ask; it opens their browser.
3. `npm run creator -- validate <content-id> --stage publish` must pass. If it fails, list the errors and stop. Human-review fields in `rights-manifest.json` are filled by the owner, not by Claude.

## Upload flow

1. **Preview** — MCP `youtube_prepare_upload` (or `npm run creator -- youtube-preview <id>`). It uploads nothing.
2. **Show the whole preview** to the owner verbatim: channel name and ID, video file and size, captions file and language, thumbnail, title, description, tags, category, privacy, made-for-kids, synthetic-content disclosure, the notes (private lock, quota) and the approval code.
3. **Wait for explicit approval of that exact upload** in this conversation (e.g. "yes, upload pilot-short-01 unlisted with code ABCD-…"). A general "go ahead" from earlier does not count.
4. **Upload** — MCP `youtube_upload_video` with the content id and approval code (or `youtube-upload <id> --approve <code>`). If the code does not match, something changed: show a new preview and ask again.
5. **Report only what the API confirmed**: URL, actual privacy (may be `private` because of the unaudited-project lock), upload/processing status, caption tracks, warnings.
6. Commit `content/projects/<id>/publish/youtube.json` so other sessions know it was uploaded.

## Follow-up tools

- `youtube_get_video_status` / `youtube-status <id>` — read-only check.
- `youtube_upload_captions` / `youtube-captions <id>` — only if the caption upload failed (needs owner confirmation).
- `youtube_set_thumbnail` / `youtube-thumbnail <id>` — long-form only; the API cannot set Shorts thumbnails.

## Never

- Public release, scheduling, deleting videos or changing channel settings (not implemented; needs a new phase and separate approval).
- Retrying an upload by deleting `publish/youtube.json`.
- Changing privacy in YouTube Studio on the owner's behalf.
