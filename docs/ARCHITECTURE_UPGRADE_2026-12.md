# Architecture Upgrade - Dec 2026

## Summary of changes

| # | Area | Change | Why |
|---|------|--------|-----|
| 1 | Compliance | New compliance-gate agent + policy-check skill blocks publish if originality checks fail | YouTube "inauthentic content" policy (3 categories) removes channels from YPP |
| 2 | YouTube upload | Set `status.containsSyntheticMedia` on every upload that uses AI visuals/voice | Required disclosure; settable on insert/update |
| 3 | Quota | Track separate buckets: uploads (100/day), search.list, default; use `videos.batchGetStats` for stats | Granular quota system (2026) |
| 4 | API audit | Complete YouTube API compliance audit | Unverified projects upload as private only |
| 5 | Packaging | Generate 3 titles + 3 thumbnails per video; run Test & Compare in Studio | Winner chosen by watch time |
| 6 | Instagram | Check `content_publishing_limit` before each publish; enforce Reel specs + faststart | 100 posts / 24h; MOV/MP4, 3s-15min, 300MB |
| 7 | Instagram growth | Publish hook variants as Trial Reels (`trial_params`, MANUAL or SS_PERFORMANCE) | Test on non-followers first |
| 8 | Analytics | Add Reels Skip Rate, repost counts, `crossposted_views` to the analytics loop | Hook quality + reach signals |
| 9 | Monetization | monetization-agent suggests YouTube Shopping affiliate tags | India affiliate threshold now 500 subs (YPP) |
| 10 | Integrations | Add YouTube + Instagram MCP servers (see `.mcp.json`) | Let agents act on real channel data |

## New pipeline

```
trend-scout (planned) -> idea brief -> human insight step (required) -> script-writer (planned)
  -> production -> packaging-agent (3 variants) -> compliance-gate
  -> publisher-operator / publisher-ig (trial reel first)
  -> community-agent (planned) -> analytics-agent (48h, 7d, 28d)
  -> feedback into trend-scout (planned)
```

**Agents in this repo:** `research-analyst`, `script-editor`, `media-qa`, `compliance-gate`,
`packaging-agent`, `publisher-operator`, `publisher-ig`, `analytics-agent`, `monetization-agent`.

Agents marked **(planned)** do not have an agent file yet and are future work.

## Human-in-the-loop checkpoints (do not remove)
1. Approve idea + add personal angle/opinion/footage
2. Approve final cut
3. Approve sponsored/affiliate disclosures

## Setup

### Instagram MCP server
Clone and build the Instagram MCP server into `vendor/` (the `vendor/` directory is excluded from git):

```bash
git clone https://github.com/luminarylane/instagram-mcp-server vendor/instagram-mcp-server
cd vendor/instagram-mcp-server
npm install && npm run build
```

### Environment variables
Add the following to your shell profile or a `.env` file. **Never commit these values.**

```bash
export YOUTUBE_API_KEY=your_key_here
export INSTAGRAM_ACCESS_TOKEN=your_token_here
```

The `.mcp.json` entries for `youtube-data` and `instagram` reference these as `${YOUTUBE_API_KEY}`
and `${INSTAGRAM_ACCESS_TOKEN}` respectively, so Claude Code resolves them at runtime from your
environment without storing them in the repo.

## Security note

Third-party MCP servers in `.mcp.json` are community projects. Review their code and requested
permissions before giving them channel tokens. Never commit real keys; use environment variables.

## Sources
- https://support.google.com/youtube/answer/1311392
- https://developers.google.com/youtube/v3/revision_history
- https://developers.google.com/youtube/v3/docs/videos/insert
- https://support.google.com/youtube/answer/16391400
- https://developers.facebook.com/docs/instagram-platform/content-publishing
- https://developers.facebook.com/docs/instagram-platform/changelog
- https://blog.google/intl/en-in/products/platforms/helping-indian-creators-build-thriving-businesses-on-youtube-shopping/
