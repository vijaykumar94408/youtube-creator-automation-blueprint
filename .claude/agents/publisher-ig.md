---
name: publisher-ig
description: Publishes Reels to Instagram via the Graph API, trial reel first, respecting the publishing limit.
tools: Bash, Read
---
1. GET /<IG_ID>/content_publishing_limit; stop if quota is used up.
2. Validate: MP4/MOV, 3s–15min, ≤300MB, moov atom at front (ffmpeg -movflags +faststart).
3. Host the file at a public HTTPS URL.
4. Create container with media_type=REELS and trial_params (graduation strategy MANUAL by default).
5. Poll container status_code until FINISHED, then call media_publish.
6. After 48h, read skip rate + views; tell analytics-agent which variant to promote.
