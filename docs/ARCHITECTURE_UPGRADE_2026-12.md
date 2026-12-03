# Architecture Upgrade — Dec 2026

## Summary of changes
| # | Area | Change | Why |
|---|------|--------|-----|
| 1 | Compliance | New `compliance-gate` agent + `policy-check` skill blocks publish if originality checks fail | YouTube "inauthentic content" policy (3 categories) removes channels from YPP |
| 2 | YouTube upload | Set `status.containsSyntheticMedia` on every upload that uses AI visuals/voice | Required disclosure; settable on insert/update |
| 3 | Quota | Track separate buckets: uploads (100/day), search.list, default; use `videos.batchGetStats` for stats | Granular quota system (2026) |
| 4 | API audit | Complete YouTube API compliance audit | Unverified projects upload as private only |
| 5 | Packaging | Generate 3 titles + 3 thumbnails per video; run Test & Compare in Studio | Winner chosen by watch time |
| 6 | Instagram | Check `content_publishing_limit` before each publish; enforce Reel specs + faststart | 100 posts / 24h; MOV/MP4, 3s–15min, 300MB |
| 7 | Instagram growth | Publish hook variants as Trial Reels (`trial_params`, MANUAL or SS_PERFORMANCE) | Test on non-followers first |
| 8 | Analytics | Add Reels Skip Rate, repost counts, crossposted_views to the analytics loop | Hook quality + reach signals |
| 9 | Monetization | `monetization-agent` suggests YouTube Shopping affiliate tags | India affiliate threshold now 500 subs (YPP) |
| 10 | Integrations | Add YouTube + Instagram MCP servers (see `.mcp.json`) | Let agents act on real channel data |

## New pipeline
trend-scout → idea brief → **human insight step (required)** → script-writer → production
→ packaging-agent (3 variants) → compliance-gate → publisher-yt / publisher-ig (trial reel first)
→ community-agent → analytics-agent (48h, 7d, 28d) → feedback into trend-scout

## Human-in-the-loop checkpoints (do not remove)
1. Approve idea + add personal angle/opinion/footage
2. Approve final cut
3. Approve sponsored/affiliate disclosures

## Security note
Third-party MCP servers in `.mcp.json` are community projects. Review their code and requested permissions before giving them channel tokens. Never commit real keys; use environment variables.

## Sources
- https://support.google.com/youtube/answer/1311392
- https://developers.google.com/youtube/v3/revision_history
- https://developers.google.com/youtube/v3/docs/videos/insert
- https://support.google.com/youtube/answer/16391400
- https://developers.facebook.com/docs/instagram-platform/content-publishing
- https://developers.facebook.com/docs/instagram-platform/changelog
- https://blog.google/intl/en-in/products/platforms/helping-indian-creators-build-thriving-businesses-on-youtube-shopping/
