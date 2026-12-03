---
name: youtube-upload
description: Upload a finished video to YouTube with full metadata, scheduling, and AI disclosure, staying within quota.
---
1. Check the quota tracker for the Video Uploads bucket (100/day).
2. Require a compliance-gate PASS file.
3. Call videos.insert with part=snippet,status,localizations:
   - status.privacyStatus=private, status.publishAt=<scheduled ISO time>
   - status.containsSyntheticMedia=<from asset manifest>
   - status.selfDeclaredMadeForKids=false (unless set otherwise)
4. Upload custom thumbnail (variant A); log variants B and C for Test & Compare.
5. Add to playlist and post a pinned first comment.
6. Record the video_id in `db/videos`.
