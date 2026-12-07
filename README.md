# YouTube Creator Automation — Portable Blueprint

**Status:** Phase 3 — local Short rendering works, and the approval-gated YouTube uploader (`creator-publisher` MCP + CLI, official YouTube Data API v3) is built and tested with a fake API. First real upload done 2026-12-03 (pilot-short-01). Public, unlisted, private and scheduled release are supported, each only with the owner's approval code for that exact video (D-040). Current details: `docs/PROJECT_STATE.md`.

## Setup on Windows (PowerShell)

Requirements: Node.js 22+ (tested on 26.14.0 LTS), FFmpeg/ffprobe, Git. See `docs/DECISIONS.md` D-011/D-012 for the winget commands.

```powershell
git clone https://github.com/vijaykumar94408/youtube-creator-automation-blueprint.git
cd youtube-creator-automation-blueprint
npm install
npm run build
npm run creator -- doctor      # checks tools; shows config with credentials masked
```

Optional local settings: copy `.env.example` to `.env.local` (git-ignored) and fill values on your own machine. Never paste secrets into chat.

YouTube upload setup (Google Cloud project, OAuth client, sign-in, the private-upload lock, quota): `docs/YOUTUBE_SETUP.md`.
After `npm run build`, Claude Code picks up the `creator-publisher` MCP server from `.mcp.json` (approve it when prompted).

## Commands

| Command | What it does |
|---|---|
| `npm run creator -- doctor` | Check Node, FFmpeg, ffprobe, Git; show configuration (secrets masked) |
| `npm run creator -- new <id> --format short\|long [--sample]` | Create a content package from templates (never overwrites) |
| `npm run creator -- validate <id> [--stage draft\|publish] [--json]` | Draft check, or the full pre-upload gate (incl. ffprobe and caption timing) |
| `npm run creator -- list` | List content packages |
| `npm run creator -- voices` | List built-in Windows voices |
| `npm run creator -- build-short <id> [--preview] [--voice ...] [--rate n] [--concurrency n]` | Render a Short: narration, captions, video, poster, automated checks (no upload) |
| `npm run creator -- youtube-login [--no-browser]` | Sign in to YouTube in your browser; login stored encrypted (DPAPI) outside the repo |
| `npm run creator -- youtube-logout` | Delete the stored login |
| `npm run creator -- youtube-channels` | Show the signed-in account's channel(s) |
| `npm run creator -- youtube-preview <id>` | Publish gate + exact upload preview + approval code (uploads nothing) |
| `npm run creator -- youtube-upload <id> --approve <code>` | Upload exactly the previewed package (privacy/schedule from metadata.json), then SRT captions, then verify |
| `npm run creator -- youtube-visibility <id> --privacy public|unlisted|private` or `--publish-at <time>` `[--approve <code>]` | Preview, then apply, a visibility change or schedule for an uploaded video |
| `npm run creator -- youtube-status <id>` | Privacy, processing and caption status of an uploaded package |
| `npm run creator -- youtube-captions <id>` / `youtube-thumbnail <id>` | Retry captions; set long-form thumbnail |
| `npm run creator -- refs-analyse [file] [--force] [--model base\|small] [--language xx]` | Analyse everything new in `references/` (videos, audio, screenshots, PDFs, notes, and links in `references/links.txt`): tools, prices, integrations, prompts, risks, steps -> `references/reports/<name>/report.md` (D-069, D-071) |
| `npm run creator -- refs-watch` / `refs-list` | Watch `references/` and analyse each new source automatically / show which reports are current |
| `npm run creator -- kb-list [--type t] [--business b] [--status s] [--search text]` | List knowledge-base entries (`knowledge/kb.json`, D-071) |
| `npm run creator -- kb-add --type t --title ... --summary ... [--business b] [--tags a,b] [--source ...]` or `kb-add --file entries.json` | Add entries; near-duplicates are refused unless `--force` |
| `npm run creator -- kb-set <id> [--status s] [--cost text] [--source ...]` / `kb-dupes` / `kb-merge <keep-id> <drop-id>` / `kb-render` | Update, find duplicates, merge, regenerate `knowledge/*.md` |
| `npm run studio` | Open Remotion Studio to preview the video templates |
| `npm test` | Unit tests (vitest) |
| `npm run check:secrets` | Scan files Git would commit for credentials |
| `npm run verify` | Build + tests + secret scan (run before every commit) |

## Repository layout

```text
src/core/            config, logger, secret redaction, content-package checks, templates
src/core/schemas/    zod schemas: metadata.json, storyboard.json, rights-manifest.json
src/cli/             the `creator` command-line tool
src/audio/           Windows voice narration, sound bed, mixing/loudness
src/captions/        word timings -> caption cues, SRT write/parse/check
src/media/           FFmpeg/ffprobe helpers and render checks
src/pipeline/        timeline building, Remotion rendering, build-short
src/video/           Remotion compositions (React) — bundled by Remotion, own tsconfig
src/youtube/         OAuth (loopback + PKCE), encrypted token store, API wrapper, approval-gated publish workflow
src/publisher-mcp/   the `creator-publisher` MCP server (stdio), registered in .mcp.json
src/analysis/        reference analysis: videos (frames, findings, report, D-069) and all other source kinds (ingest.ts, D-071)
src/knowledge/       knowledge base: schema, duplicate detection, merge, Markdown views (D-071)
scripts/             helper scripts (secret scan, Windows TTS, DPAPI token encryption, video-analysis worker + setup)
references/          your references (videos, audio, screenshots, PDFs, notes, links.txt) and their reports
knowledge/           knowledge base kb.json + generated Markdown views (D-071)
content/projects/    one folder per video (renders/audio are git-ignored)
.claude/skills/      project skills (status of each is in its SKILL.md)
.claude/agents/      project subagents
docs/                decisions, project state (handoff), security, research
```

This project is designed so different Claude Code accounts can understand and continue the same automation by opening the same project folder (or cloning the same private Git repository).

## Goal

Build a local, niche-agnostic creator workflow that can:

1. Research and plan original content.
2. Create a script, storyboard, narration, subtitles, description, tags and thumbnail brief.
3. Produce a vertical YouTube Short and a horizontal long-form video from reusable templates.
4. Validate media, captions, metadata, licensing and policy disclosures.
5. Upload directly to YouTube through the official YouTube Data API.
6. Add a separate SRT caption track and a thumbnail where supported.
7. Schedule or publish only after the user approves the exact video and metadata.
8. Add Instagram Reels publishing later through the official Instagram API or a publishing adapter.

## Final architecture decision

- **Claude Code:** the director/orchestrator; project instructions and workflows live in this repository.
- **Node.js + TypeScript:** deterministic local workflow CLI and publishing MCP server.
- **Remotion:** create/composite animated video scenes using React.
- **FFmpeg + ffprobe:** render/encode, mux audio, resize, validate duration and create final media files.
- **Narration:** initially support a local TTS adapter or user-provided voice recording. Do not hard-code a paid AI voice provider.
- **Captions:** generate timed `.srt` files and burn readable subtitles into the video. Also upload a separate caption track to YouTube when authorised.
- **YouTube publishing:** official YouTube Data API v3 OAuth. Avoid browser clicks as the main upload mechanism.
- **Instagram later:** Meta Instagram publishing API, which needs a Creator/Business professional account and authorised app/token setup; it is not for personal accounts.
- **Optional scheduler:** self-hosted Postiz or n8n can be evaluated later. Do not make the first MVP depend on a paid scheduler.

## First milestone

Create ONE original 20–30 second vertical pilot Short with:

- 1080×1920 MP4, H.264 video and AAC audio;
- voiceover and sound bed;
- burned-in captions;
- a matching `.srt` file;
- title, description, hashtags/tags and a thumbnail/cover asset where applicable;
- a QA report and rights/source manifest.

Review it locally first. Then upload it as **Unlisted** through the YouTube API and verify the title, description and caption track. Do not publish publicly until the user explicitly approves.

## Start here

1. Read `CLAUDE.md`.
2. Read `ARCHITECTURE.md` and `BUILD_ROADMAP.md`.
3. Read `docs/PORTABILITY_AND_ACCOUNTS.md` and `docs/SECURITY_AND_APPROVAL.md`.
4. Follow `MASTER_PROMPT.md` in Claude Code.
5. Work one phase at a time. Do not implement all phases in one uncontrolled pass.

## Important

A Claude Pro subscription pays for Claude Code usage, not for every external service. YouTube API software use has a quota, not a guarantee of unlimited use. Paid video-generation APIs, hosting, storage and some publishing schedulers can still cost money. See `docs/RESEARCH_AND_LIMITATIONS.md`.

## 2026-12 Architecture Upgrade

Full details: [docs/ARCHITECTURE_UPGRADE_2026-12.md](docs/ARCHITECTURE_UPGRADE_2026-12.md)

### New agents (`.claude/agents/`)
| Agent | Purpose |
|-------|---------|
| `compliance-gate` | Blocks publish on policy violations (originality, disclosure, YPP rules) |
| `packaging-agent` | Generates 3 title + 3 thumbnail variants per video for A/B testing |
| `publisher-ig` | Publishes Reels to Instagram via Graph API; trial reel first |
| `analytics-agent` | Pulls YouTube + Instagram performance at 48h / 7d / 28d |
| `monetization-agent` | Suggests affiliate tags, sponsor fits, and IG collab decisions |

### New skills (`.claude/skills/`)
| Skill | Purpose |
|-------|---------|
| `youtube-upload` | Quota-aware upload with AI disclosure and scheduling |
| `policy-check` | Originality scorer (0-100); minimum 70 to proceed to production |

### New MCP servers (`.mcp.json`)
| Server | Purpose |
|--------|---------|
| `youtube-studio` | npx youtube-studio-mcp - Studio actions |
| `youtube-data` | npx zubeid-youtube-mcp-server - Data API v3 (needs YOUTUBE_API_KEY) |
| `instagram` | vendor/instagram-mcp-server - Graph API (needs INSTAGRAM_ACCESS_TOKEN) |

### Updated pipeline
```
trend-scout (planned) -> idea brief -> human insight (required) -> script-writer (planned) -> production
  -> packaging-agent (3 variants) -> compliance-gate -> publisher-operator / publisher-ig
  -> community-agent (planned) -> analytics-agent (48h, 7d, 28d) -> feedback into trend-scout (planned)
```

### Human-in-the-loop checkpoints (do not remove)
1. Approve idea + add personal angle / opinion / footage
2. Approve final cut
3. Approve sponsored / affiliate disclosures
