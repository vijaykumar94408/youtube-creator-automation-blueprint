---
name: publish-youtube
description: Upload a fully reviewed content package to YouTube through the creator-publisher MCP, after showing the exact preview and getting the owner's explicit approval.
---

# Publish to YouTube

Status: **NOT BUILT YET — Phase 3.** There is no uploader yet. Never upload through a browser instead.

Rules that must hold when it is built:
1. `npm run creator -- validate <content-id> --stage publish` must pass.
2. Show the exact preview: channel, file, size, duration, aspect ratio, title, description, tags, caption file and language, thumbnail, privacy, scheduled time, made-for-kids and synthetic-media flags.
3. Wait for the owner's explicit yes to that exact package.
4. The first upload is `unlisted`. Public release or scheduling needs a separate explicit approval.
5. Verify the result through the API (video id, privacy, caption track) before saying it is uploaded.
6. Unaudited YouTube API projects may force uploads to private — check the current policy in Phase 3.
