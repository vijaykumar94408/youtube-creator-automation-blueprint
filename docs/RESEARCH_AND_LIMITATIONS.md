# Current research and limitations (checked 2026-12-02)

## Closest tools found

### Postiz

- Agentic social media scheduler with MCP/CLI/API and support for YouTube and Instagram.
- Cloud version is paid (the site advertises a $29/month starting tier after a 7-day $0 trial).
- Self-hosted version is open source (AGPL-3.0). Self-hosting avoids the Cloud subscription, but you maintain infrastructure, updates, backups, platform apps/credentials and any external AI provider keys.
- It is a publishing/scheduling system, not a guaranteed free unlimited cinematic video generator.
- https://postiz.com/ and https://github.com/gitroomhq/postiz-app

### PostOnce

- Hosted MCP servers can upload/schedule YouTube videos/Shorts and Instagram Reels using platform APIs.
- Free trial is 7 days without a card; this is not a permanent free publishing tier.
- Platform skills and GitHub repositories may be free, but actual hosted publishing is paid after trial.
- https://postonce.to/mcp/youtube
- https://postonce.to/mcp/instagram

### n8n Community

- Self-hosted Community edition is free for eligible own/internal use under its Sustainable Use License.
- It is a workflow orchestrator, not a full content generator or video editor. Hosted n8n plans are paid.
- https://n8n.io/pricing/
- https://support.n8n.io/article/can-i-use-your-license-for-my-use-case

### Other candidate: Postbase

- Open-source / MCP-native scheduler with YouTube support.
- Its current repository says Instagram, Facebook and Threads are coming soon, so it does not meet the current YouTube + Instagram requirement by itself.
- https://github.com/postbasehq/postbase

## Platform/API facts

### YouTube

- YouTube Data API v3 supports `videos.insert` with title, description, tags and video status/metadata.
- It supports a scheduled publish time through `status.publishAt`.
- `captions.insert` uploads a separate caption track; the current documented quota cost is 400 units.
- `thumbnails.set` can upload a custom thumbnail where supported.
- The default quota documentation lists 100 `videos.insert` calls/day and 100 `search.list` calls/day in separate buckets, plus 10,000 units/day for other methods. Quotas and policies can change.
- API upload software use has no per-upload fee in the standard quota, but developer project setup, OAuth and quota restrictions still apply.
- https://developers.google.com/youtube/data/reference/rest/v3/videos/insert
- https://developers.google.com/youtube/data/reference/rest/v3/captions/insert
- https://developers.google.com/youtube/data/determine_quota_cost

### Instagram

- The Instagram API can publish for Professional accounts (Business or Creator); it does not publish for ordinary consumer/personal accounts.
- The Facebook Login route requires a Page linked to the Professional Instagram account. Instagram Login has a separate permissions route.
- Publishing a Reel uses a media container and a publish step. The video must be publicly reachable by Meta while it fetches the media.
- https://www.postman.com/meta/instagram/documentation/6yqw8pt/instagram-api

### Claude Code portability and browser

- `CLAUDE.md`, project skills, agent files and project-scoped `.mcp.json` can be stored in the project/repository. A second Claude Code account can read them when it opens the same project, but must separately authenticate its own Claude session and external services.
- Claude in Chrome shares browser login state with Claude Code and requires the extension and permissions. It works in a visible browser; it may pause for login/CAPTCHA. Current docs say the extension must be signed into the same Claude account/organisation as Claude Code.
- Claude in Chrome supports browser actions and file uploads; documented local-file attachment limit is 10 MB per upload. Prefer the API for large video files.
- Claude Code computer-use CLI is documented as a macOS research preview; for Windows browser tasks use Claude in Chrome or Playwright MCP.
- https://code.claude.com/docs/en/chrome
- https://code.claude.com/docs/en/settings
- https://code.claude.com/docs/en/how-claude-code-works
- https://code.claude.com/docs/en/computer-use

## Cost reality

A zero-subscription software stack is possible for a personal local baseline (Node, TypeScript, FFmpeg, local assets, official YouTube API, custom local MCP). Remotion currently offers a free licence for individuals and organisations up to three people subject to its terms, but it also lists a separate paid Automators offering for certain automated video-creation products; confirm the licence that applies to the actual use before scaling. It is not honest to promise the entire operation is free with unlimited AI video generation, hosting, cloud storage, social scheduling, API usage or model inference. A Claude Pro plan also has usage limits and does not pay for third-party video APIs or a hosted social scheduler.
