# Architecture decisions

| ID | Decision | Reason | Status |
|---|---|---|---|
| D-001 | Niche remains undecided | User requested research before choosing a niche | Accepted |
| D-002 | Claude Code is the director; repo files are source of truth | Enables account portability | Accepted |
| D-003 | Node.js + TypeScript for local orchestration | Reusable, testable, Windows-friendly | Accepted |
| D-004 | Remotion + FFmpeg for video production | Open-source/local baseline; no paid generation dependency | Accepted |
| D-005 | Official YouTube Data API for upload | More reliable than UI automation for large files | Accepted |
| D-006 | One local `creator-publisher` MCP interface | One tool surface for YouTube now and Instagram later | Accepted |
| D-007 | Pilot uploads as Unlisted | Allows verification before public release | Accepted |
| D-008 | Instagram publishing is optional Phase 5 | Requires professional account, Meta app/token and publicly fetchable media | Accepted |
| D-009 | Postiz/n8n evaluated only after the YouTube MVP | Avoid extra server complexity before the core workflow works | Accepted |
| D-010 | Human approval before public publishing | Protects channel from errors, copyright and accidental posts | Accepted |

## Phase 0 decisions (proposed 2026-12-02, approved by owner 2026-12-03)

| ID | Proposal | Reason | Status |
|---|---|---|---|
| D-011 | Upgrade Node.js 20 → current LTS via winget before Phase 1 | Node 20 is end-of-life; Remotion and the MCP SDK track current LTS | Accepted |
| D-012 | Install FFmpeg via `winget install Gyan.FFmpeg.Essentials` | Required for encode/probe; free; no Python/WSL needed | Accepted |
| D-013 | Keep the toolchain Node-only (no Python): whisper.cpp via `@remotion/install-whisper-cpp`, thumbnails via Remotion `renderStill` | Fewer installs; Python is absent on this machine | Accepted |
| D-014 | Narration order: owner recording → Windows built-in voices → Piper (per-voice licence approval) | Zero cost; avoid non-commercial voice licences | Accepted |
| D-015 | Render profile for 8 GB RAM: concurrency 1–2, 540p previews, final 1080p | Machine has 7.8 GB RAM and an integrated GPU | Accepted |
| D-016 | `git init` + private GitHub repo (via `gh`) as the portability mechanism | Cross-account handoff requires a shared repo | Accepted — local repo done; GitHub repo pending owner `gh auth login` |

## Phase 1 decisions (2026-12-03)

| ID | Decision | Reason | Status |
|---|---|---|---|
| D-017 | One npm package (not a multi-package workspace): `src/core`, `src/cli`, later `src/video` and `src/publisher-mcp`. `.mcp.json.example` points to `dist/publisher-mcp/index.js` | Simpler for a beginner; one build, one test run | Accepted |
| D-018 | Runtime dependencies limited to `zod` (schemas) and `commander` (CLI). No `dotenv` (Node reads `.env.local` via `util.parseEnv`) and no logging library | Fewer dependencies; full control over secret redaction | Accepted |
| D-019 | Two validation stages: `draft` (planning files valid) and `publish` (full gate: no TODOs, media present, commercial-use rights, completed human review). Phase 3 upload code must call the publish gate | Enforces SECURITY_AND_APPROVAL.md in code, not only in docs | Accepted |
| D-020 | `sample: true` packages can never pass the publish gate. `sample-pilot-short` is the neutral test package | Test content can't be uploaded by mistake | Accepted |
| D-021 | `publishAt` is only valid with privacy `private`; default privacy `unlisted` | Matches YouTube scheduling behaviour and D-007 | Accepted |
| D-022 | `npm run check:secrets` scans every file Git would commit; run via `npm run verify` before each commit | "No secrets in Git" must be checked, not assumed | Accepted |

## Phase 2 decisions (2026-12-03)

| ID | Decision | Reason | Status |
|---|---|---|---|
| D-023 | Owner's standing instruction: work autonomously (install project deps, build, render, commit/push branches, merge approved phases). Stop only for OAuth/account sign-in, credentials, any platform upload/publish/schedule/delete, or paid services | Owner request 2026-12-03 | Accepted |
| D-024 | Narration: Windows SAPI voice via `scripts/tts-windows.ps1`, default "Microsoft Zira Desktop" (owner chose Windows voice). Use-in-published-video terms still need owner confirmation (`narration.permissionConfirmed`) | Zero cost, offline; Zira's word timings measured most accurate | Accepted |
| D-025 | Word timings from SAPI `SpeakProgress`, recorded in the voice's native format and rescaled per clip with an end bookmark (SAPI reports ~1.378× real time for Zira). Verified within ~40 ms of real speech onsets. No speech-recognition step needed | Exact captions without whisper.cpp; D-013 fallback remains available | Accepted |
| D-026 | Remotion renders video only (muted); FFmpeg builds narration track, generated sound bed, mix and mux. `colorSpace: 'bt709'` for standard yuv420p | One place for audio processing; avoids full-range yuvj420p output | Accepted |
| D-027 | Audio: narration stereo + 3:1 compression, then two-pass loudnorm to −14 LUFS / −1.5 dBTP; checked automatically (±1 LU, peak ≤ −1 dBTP) | TTS voices are peaky; plain normalisation stopped at −15.8 LUFS | Accepted |
| D-028 | On-screen font: Inter via `@fontsource/inter` (SIL OFL 1.1), bundled locally | Clear commercial-use licence; no network at render time | Accepted |
| D-029 | Remotion 4.0.548 pinned; npm `overrides` forces `ws` 8.23.1 (fixes GHSA-37g9-w4hg-h9qr in Remotion's pinned 8.21.0). Remotion downloads Chrome Headless Shell into `node_modules` on first render | `npm audit` clean; same-major patch | Accepted |
| D-030 | Scene length follows the real narration (150 ms lead-in + speech + 450 ms tail); storyboard `durationSec` is only the estimate for silent scenes | Keeps captions, visuals and audio in sync | Accepted |

## Phase 3 decisions (2026-12-03)

| ID | Decision | Reason | Status |
|---|---|---|---|
| D-031 | Phase 3 uploads are `unlisted` or `private` only. `public` privacy and `publishAt` scheduling are refused in code (`buildVideoRequest`), not just in docs. `notifySubscribers=false` | CLAUDE.md approval rules; public release needs a later phase and separate approval | Accepted |
| D-032 | Every upload needs an approval code: a hash of channel id, video/caption/thumbnail sha256, and the full request body (title, description, tags, category, language, privacy, made-for-kids, synthetic disclosure). Any change → new code → new preview and approval | Owner approves the exact action, account, asset and metadata | Accepted |
| D-033 | Duplicate guard: `content/projects/<id>/publish/youtube.json` is written immediately after `videos.insert` and committed. A package with this file cannot be uploaded again | Retries or other sessions can't double-upload | Accepted |
| D-034 | OAuth: Google "Desktop app" client, loopback redirect on 127.0.0.1 (random port), PKCE S256 + `state`, `access_type=offline`. Scopes `youtube.upload` + `youtube.force-ssl` (captions.insert requires force-ssl) | Google's recommended flow for installed apps; no secret in the URL; minimal scopes for the feature set | Accepted |
| D-035 | Tokens stored outside the repo at `%LOCALAPPDATA%\creator-publisher\youtube-oauth.bin`, encrypted with Windows DPAPI (CurrentUser + app entropy) via `scripts/dpapi.ps1`; secret passed on stdin, never on a command line. Refreshed tokens are re-saved | OS credential protection without a native npm module; only this Windows user can decrypt | Accepted |
| D-036 | Dependencies: `@googleapis/youtube` 40.1.0 (official per-API client), `google-auth-library` 11.3.4, `@modelcontextprotocol/sdk` 1.32.2. `npm audit`: 0 vulnerabilities | Official clients; per-API package is much smaller than `googleapis` | Accepted |
| D-037 | `creator-publisher` MCP (stdio) exposes 7 tools: auth_status, list_channels, prepare_upload, upload_video, upload_captions, set_thumbnail, get_video_status. No login, delete, public-publish or channel-settings tools. Sign-in only via the owner's terminal. `.mcp.json` committed (no secrets) | Small typed tool set per CLAUDE.md | Accepted |
| D-038 | Captions: package SRT uploaded as a separate track after the video. A caption failure keeps the video recorded and is retried with `youtube-captions`. Custom thumbnails only for long-form (the API cannot set Shorts thumbnails) | Partial failures must not cause re-uploads | Accepted |
| D-039 | Unaudited API projects (created after 2020-07-28) get uploads locked to private. The tools report requested vs. actual privacy; the owner may apply for the audit (docs/YOUTUBE_SETUP.md). No workaround is automated | Honest reporting; policy compliance | Accepted |

## Phase 3b decisions (2026-12-03)

| ID | Decision | Reason | Status |
|---|---|---|---|
| D-040 | Supersedes D-031. Owner asked for all three release options: upload as **public**, change an uploaded video's **visibility** (public/unlisted/private), and **schedule** (private + `publishAt`, at least 15 minutes ahead, with a time zone). Each still needs its own preview and approval code (D-032), which covers the privacy and the time. `notifySubscribers` is true only for an immediate public upload | Owner request 2026-12-03; CLAUDE.md requires explicit approval of each exact public/schedule action, which the per-video code enforces | Accepted |
| D-041 | Visibility changes use `videos.update(part=status)` and re-send made-for-kids, synthetic disclosure, embeddable, license and publicStatsViewable, because YouTube resets status fields that are left out. Each change is appended to `publish/youtube.json` (`visibilityChanges`). Scheduling an already-public video is refused (YouTube does not allow it) | Prevent silent loss of the disclosure / made-for-kids settings | Accepted |
| D-042 | Status output labels caption tracks `[uploaded]` (standard) vs `[YouTube auto]` (asr), and distinguishes "locked private" from "changed in YouTube Studio" | First real upload showed both cases | Accepted |

## Phase 4 "test & learn" decisions (2026-12-03)

| ID | Decision | Reason | Status |
|---|---|---|---|
| D-043 | Channel topic (replaces D-001 "undecided"): LEARNwithVIAN = "Learn one useful thing in under 60 seconds", tested with 4 series (How does it work? / Brain & study tricks / Quick life skills / Did you know?). Details: `docs/GROWTH_TEST_PLAN.md` | Owner asked Claude to pick a broad, global topic and test before narrowing; owner approved | Accepted |
| D-044 | Test three languages: English, Hindi, Telugu. Choose by views and average % viewed first; RPM only as tie-breaker (no revenue data before monetisation; public RPM estimates disagree widely) | Owner request; honest about money data | Accepted |
| D-045 | Several uploads per day, capped at about 4 Shorts/day by the free 10,000-unit API quota (~2,000 units per Short with captions). Each video is still owner-reviewed (batched) and approved by preview code. No repetitive templated content | Owner request within quota and policy | Accepted |
| D-046 | Voices: English = Windows voices; Hindi = Windows Kalpana/Hemant (owner installs the speech pack); Telugu = Piper te_IN-padmavathi / te_IN-venkatesh (CC BY 4.0, credit in description) pending owner approval. Piper hi_IN pratham/priyamvada are non-commercial and rejected | Licences checked 2026-12-03 from MODEL_CARDs | Accepted (Telugu pending owner) |
| D-047 | Phase 4 is re-scoped from "long-form" to "test & learn" (multi-language Shorts, better visuals, batch flow, YouTube Analytics reports). Long-form moves to Phase 5 | Owner priority: growth testing first | Accepted |
| D-048 | Background music: YouTube Audio Library tracks marked "attribution not required" (or with their credit text copied into the description), downloaded by the owner into `assets/music/youtube-audio-library/` and listed in `assets/music/tracks.json`; code-generated beds remain the fallback. No trending or commercial songs, and no Shorts "Add sound" songs (in-app licence only; the API cannot attach them). Audio Library music is used on YouTube only until its terms for other platforms are checked | Content ID claims send revenue to the rights owner and can mute or block a video; the Audio Library is free and allowed in monetised videos | Accepted |
| D-049 | Fonts for Indian scripts: Noto Sans Devanagari and Noto Sans Telugu (`@fontsource`, 5.3.0, OFL 1.1), bundled locally as per-glyph fallbacks after Inter | Inter has no Devanagari/Telugu glyphs; OFL allows commercial use | Accepted |
| D-050 | Narration router `src/audio/narrator.ts` with an approved-voice catalogue (licence and credit per voice). Default voice by language: en = OneCore Mark, hi = OneCore Kalpana, te = Piper padmavathi. Hindi speech pack installed 2026-12-03 (Windows capability `Language.TextToSpeech~~~hi-IN`, owner approved the UAC prompt). Piper 2023.11.14-2 Windows build (MIT, archived upstream; the newer piper1-gpl needs Python) and the two Telugu voices were downloaded to the git-ignored `tools/piper` via `scripts/setup-piper.ps1`. The owner delegated the Telugu voice approval ("do all these by yourself … do what was needed", 2026-12-03). Piper gives no word timings: they are estimated from pauses (silencedetect) and word length. Voices with a credit requirement block the build check and the upload until the description contains the credit | Three-language test needs free, licensed voices | Accepted |
| D-051 | Daily content engine (owner request 2026-12-03): the most Shorts the quota allows plus one longer "trending information" video every day, driven by a daily trend scan. See ARCHITECTURE.md §9. Long-form becomes Phase 5 | Owner goal | Accepted |
| D-052 | Daily quota plan: 1 long (2,050 units) + 4 Shorts without an SRT upload (1,600 each; captions burned in), or + 3 Shorts with SRT. Releases spread with `publishAt` after one morning batch approval. More needs Google's free quota/audit request. **Owner chose 1 long + 4 Shorts without an SRT upload, and a morning batch review (2026-12-03)** | Free 10,000 units/day | Accepted |
| D-053 | English "natural" voice: Kokoro-82M via kokoro-js 1.2.1 (Apache-2.0, 28 en-US/en-GB voices; no Hindi in the JS build). Evaluated 2026-12-03: works on CPU, about 2.3 s per second of speech plus a 70 s model load. `npm audit` reports high findings in its transitive `sharp`/libvips (image decoding, no fix available) and `tar`, so it runs as an **isolated tool** in git-ignored `tools/kokoro` (own node_modules, separate process, text input only; never imported by the main package, whose audit stays clean). Paid or ToS-restricted "viral" voices (ElevenLabs, TikTok, Edge online voices) and any voice cloning are not used | Natural voice for free; contain dependency risk. Owner chose Kokoro for English (2026-12-03) | Accepted |
| D-054 | Trend-content rules: trends are used as topics only; never other creators' footage, songs, thumbnails or scripts. Two reputable sources per claim. Avoid tragedies, crime, elections, medical/legal/financial advice and rumours. Quote Shorts only with verified attribution plus explanation (no bare quote-plus-music templates: YouTube's "generic/repetitive" monetisation rule). Every video has a distinct script and visuals | Copyright, misinformation and monetisation policy | Accepted |
| D-055 | Trend sources: YouTube Data API `videos.list chart=mostPopular` (official, 1 unit/page, any region/category); the Google Trends "Trending now" RSS feed (public feed, geo=IN; no scraping of Trends pages); public news RSS headlines for discovery only. First scan 2026-12-03: India trending = 86/195 Music, 73 Gaming, 1 Education; 102/195 Hindi audio. Most trending videos are licensed songs and game streams, which cannot be reused | Free, policy-safe discovery | Accepted |
| D-056 | Login asks for a third, read-only scope `yt-analytics.readonly` (YouTube Analytics API enabled in project creator-publisher on 2026-12-03 by the owner, via the Claude Chrome extension). It can read reports only; it cannot change videos or the channel. Stored logins from before this need one new `youtube-login` | Views/retention per language and series for the growth test | Accepted |
| D-057 | Music library round 1: 12 YouTube Audio Library instrumentals, all "Attribution not required" (4 calm, 4 upbeat, 4 inspiring), downloaded 2026-12-03 by the owner (Chrome extension) and listed with SHA-256 in `assets/music/tracks.json`; files git-ignored. Used on YouTube only | Licensed background music at no cost (D-048) | Accepted |
| D-058 | Trend research = public numbers only, through the official API (`trend-scan`). Never download other creators' Shorts, videos or Reels (YouTube/Instagram terms, copyright, reused-content policy). The owner asked to download trending videos; Claude declined and offered metadata analysis instead (2026-12-03) | Legal, policy-safe | Accepted |
| D-059 | Owner's architecture branch `architecture-upgrade-2026-12` merged up to 761307a. Fixes: compliance-gate moved to `.claude/agents`; the broken `.gitignore` rename (b9e62d8) was left out; `vendor/` was added to `.gitignore`. The 3 community MCP servers are left out of `.mcp.json` until reviewed and pinned (**owner chose this 2026-12-05**) | Secrets safety, CLAUDE.md official-API rule | Accepted |
| D-060 | Quota facts verified 2026-12-05 (Google quota calculator + revision history). videos.insert and search.list each have their own 100/day bucket (1 per call); captions.insert 400, thumbnails.set 50 and videos.update 50 use the shared 10,000/day. Unaudited uploads are no longer locked to private (2026-11-02). Shorts custom thumbnails are allowed via the API (2026-11-03). This replaces the D-045/D-052 limit of 4 Shorts a day: the limits are now review time, render time and quality | Official docs changed | Accepted |
| D-061 | Visuals: each scene gets a picture. Real photos come from **Pixabay** (free API key, commercial use, no attribution needed) for real things. AI images come from **Cloudflare Workers AI FLUX.1-schnell** (model Apache-2.0; free 10,000 neurons/day, hard stop with no billing on the free plan) for concepts. Pollinations was not used (its commercial terms could not be confirmed). Every image is listed in the rights manifest with source and licence. AI images are checked by a human and disclosed (containsSyntheticMedia). **Owner chose "Both" 2026-12-05** | The same gradient on every video was not engaging (owner feedback) | Accepted |
