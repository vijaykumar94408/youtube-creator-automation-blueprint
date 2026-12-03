---
name: youtube-upload
description: Upload a finished video to YouTube with full metadata, MCP preview/approval gate, scheduling, AI disclosure, and quota tracking.
---

## Pre-flight
1. Run `npm run creator -- doctor` - OAuth client must show as configured (masked). If not, direct the owner to `docs/YOUTUBE_SETUP.md` steps 1-5. Never ask for credentials in chat.
2. Run `npm run creator -- validate <content-id> --stage publish`. Stop and list errors if it fails; human-review fields in `rights-manifest.json` are filled by the owner, not by Claude.
3. Check the quota tracker for the Video Uploads bucket (100/day). Stop if quota is used up.
4. Require a compliance-gate PASS file at `reports/compliance/<video_id>.json`. Do not proceed without it.

## Preview and approval (MCP flow - no upload yet)
5. Call MCP `youtube_prepare_upload` (or `npm run creator -- youtube-preview <id>`). This uploads nothing.
6. Show the **complete preview** to the owner verbatim: channel name and ID, video file and size, captions file and language, thumbnail, title, description, tags, category, privacy, made-for-kids, `containsSyntheticMedia` value, any quota notes, and the approval code.
7. Wait for explicit approval of **that exact upload** in this conversation (e.g. 'yes, upload pilot-short-01 unlisted with code ABCD-...'). A standing 'go ahead' from earlier does not count.

## Upload
8. Call MCP `youtube_upload_video` with the content id and approval code. If the code does not match, show a new preview and ask again.
9. Set in metadata: `status.privacyStatus`, `status.publishAt` (ISO time with timezone, e.g. `2026-12-05T18:00:00+05:30`), `status.containsSyntheticMedia` (from asset manifest), `status.selfDeclaredMadeForKids=false` (unless overridden).
10. Upload custom thumbnail (variant A); log variants B and C for Test & Compare.
11. Add the video to the channel playlist and post a pinned first comment.
12. Record the `video_id` in `db/videos`.
13. Commit `content/projects/<id>/publish/youtube.json` so other sessions know the upload is done.
14. Report only what the API confirmed: URL, actual privacy (may be private due to unaudited-project lock), upload/processing status, caption tracks, warnings.

## Make public or schedule later
- Call MCP `youtube_prepare_visibility_change` -> show preview -> owner approves -> `youtube_set_visibility`.
- An already-public video cannot be scheduled.

## Never
- Upload without showing the full preview and getting the owner's explicit approval of that exact video.
- Request or print credentials or tokens.
- Make a video public or scheduled without an approved visibility preview.
- Delete videos or change channel settings.
- Retry an upload by deleting `publish/youtube.json`.
- Change privacy in YouTube Studio on the owner's behalf.
