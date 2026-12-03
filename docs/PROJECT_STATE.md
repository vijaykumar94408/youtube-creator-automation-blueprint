# Project state / cross-account handoff

**Last updated:** 2026-12-03
**Current phase:** Phase 3 — **uploader built and tested against a fake API; waiting for the owner's Google setup, sign-in, pilot review and upload approval** (branch `phase-3-youtube`). Phases 0, 1 and 2 are complete and merged to `main`.

**Working mode (D-023):** the owner asked Claude to work autonomously. Stop only for OAuth/account sign-in, credentials, any platform upload/publish/schedule/delete, or paid services.

## Current status

| Area | State |
|---|---|
| Niche | Undecided (D-001). Neutral test subject only. |
| Tools on this machine | Node.js 26.14.0 LTS, FFmpeg/ffprobe 9.0.2 Essentials, Git 2.56.0, gh 2.104.0 (logged in as `vijaykumar94408`). |
| npm packages | zod 4.6.7, commander 15.1.0, remotion / @remotion/* 4.0.548, react / react-dom 19.3.1, @fontsource/inter 5.3.0, **@googleapis/youtube 40.1.0, google-auth-library 11.3.4, @modelcontextprotocol/sdk 1.32.2**; dev: typescript 7.0.2, vitest 5.1.2. Override: ws 8.23.1 (D-029). `npm audit`: 0 vulnerabilities. |
| Git | Private repo https://github.com/vijaykumar94408/youtube-creator-automation-blueprint. `main` = Phase 2 + owner decisions (86b9545). Phase 3 on branch `phase-3-youtube`. |
| Creator CLI | `doctor`, `new`, `validate`, `list`, `voices`, `build-short`, `youtube-login`, `youtube-logout`, `youtube-channels`, `youtube-preview`, `youtube-upload`, `youtube-status`, `youtube-captions`, `youtube-thumbnail`. |
| `creator-publisher` MCP | Built (`src/publisher-mcp/index.ts`, registered in `.mcp.json`). Verified over stdio: starts, lists 7 tools, `youtube_auth_status` answers, bad approval codes rejected. **Not yet connected to YouTube** (no OAuth client). |
| YouTube OAuth / Google Cloud | **In progress (owner).** Project `creator-publisher` created, YouTube Data API v3 enabled, consent screen External in **Testing** with the owner as test user (Publish app disabled, see risk 2). Desktop client created; owner filled `.env.local`. **Signed in 2026-12-03**: both scopes granted, login stored encrypted (DPAPI). Channel: **LEARNwithVIAN** (`UCILCkgkKE0UvOCqHz_P2UMA`, @learnwithvian), verified with `youtube-channels`. Note: PowerShell blocks `npm.ps1` on this machine; use `npm.cmd run creator -- ...` in the owner's terminal. |
| Pilot Short | `content/projects/pilot-short-01/render/short.mp4`, 26.87 s, automated checks PASS. Owner accepted the Zira voice terms and kept the synthetic-media disclosure (`true`). Publish gate: **FAIL, 7 owner-only errors** (QA TODOs, reviewer/date, factual, rights, captions, child-safety, final-render confirmations). |
| Uploads done | **None.** |
| Instagram / Meta | Not configured (Phase 5, optional). |
| Public publishing / scheduling | Refused in code (D-031). |

## Phase 3 results (2026-12-03)

**Research re-checked (YouTube Data API v3, Dec 2026):**
- Projects created after 28 July 2020 that have not passed an API compliance audit get uploads locked to **private** (D-039).
- Quota per call: videos.insert 1,600, captions.insert 400, thumbnails.set 50; default 10,000 units/day.
- `status.containsSyntheticMedia` can be set on insert.
- While the OAuth consent screen is in Testing mode, refresh tokens expire after 7 days.
- `captions.insert` requires the `youtube.force-ssl` scope.

**Built:**

| Piece | File | Notes |
|---|---|---|
| Token encryption | `scripts/dpapi.ps1`, `src/youtube/tokenStore.ts` | DPAPI CurrentUser + entropy; stdin/stdout only (D-035) |
| OAuth | `src/youtube/auth.ts` | Desktop client, 127.0.0.1 loopback, PKCE S256, state, offline access, scope check, refreshed tokens re-saved, clear message on `invalid_grant` (D-034) |
| API wrapper | `src/youtube/api.ts` | `YouTubeApi` interface: channels.list, videos.insert (resumable media, notifySubscribers=false), captions.insert, thumbnails.set, videos.list, captions.list |
| Publish workflow | `src/youtube/publish.ts` | Publish gate → channel check → preview + approval code (D-032) → insert → state file (D-033) → captions → thumbnail (long only) → verify, reporting requested vs. actual privacy |
| Session helper | `src/youtube/session.ts` | Wraps API calls with auth error explanations |
| MCP server | `src/publisher-mcp/index.ts`, `.mcp.json` | 7 tools (D-037); logs to `logs/`, never stdout |
| Owner guide | `docs/YOUTUBE_SETUP.md` | Google Cloud, consent screen, Desktop client, `.env.local`, sign-in, private lock + audit form, quota, troubleshooting |

**Tests:**

| Check | Result |
|---|---|
| Unit tests | **69 passed** in 8 files. 15 are new: request mapping, public/schedule refusal, channel selection, approval-code sensitivity, gate refusal without API calls, preview → wrong code refused → correct code uploads once, duplicate refused, changed file invalidates code, caption failure recorded + retry, private-lock warning, status needs upload, DPAPI round trip (ciphertext does not contain the token) |
| Build + secret scan | PASS (`npm run verify`) |
| MCP stdio smoke test | PASS (initialize, tools/list = 7 tools, auth_status, input validation) |
| CLI without credentials | Clear messages: "OAuth client is not configured … see docs/YOUTUBE_SETUP.md"; "Not signed in" |
| **Real upload to YouTube** | **Not done — needs the owner (see below)** |

## Owner actions pending (in order)

1. **Google setup** — follow `docs/YOUTUBE_SETUP.md` steps 1–5.
   - Create the project, enable the API, set up the consent screen and add yourself as a test user.
   - Create a Desktop OAuth client and put its ID and secret into `.env.local` yourself. **Never paste them into chat.**
   - Consider "Publish app" to avoid the 7-day login expiry.
2. **Sign in:** `npm run build`, then `npm run creator -- youtube-login`. Pick the channel's account and allow both permissions.
3. **Pilot review:**
   - Watch `render/short.mp4`.
   - Confirm the remaining review items: reviewer name and date, factual claims, rights, captions, child safety/ad suitability, final render.
   - Either edit `qa-report.md` and the `review` block in `rights-manifest.json`, or tell Claude the answers to record.
4. **Approve the upload:**
   - Claude runs `youtube-preview pilot-short-01` and shows the exact preview with its approval code.
   - Reply with explicit approval of that exact upload (unlisted; it will probably be locked to private).
   - Then Claude runs the upload and verifies it.
5. Optionally, apply for the API audit to lift the private lock: https://support.google.com/youtube/contact/yt_api_form

## Machine (inspected 2026-12-02)

| Item | Value | Notes |
|---|---|---|
| OS | Windows 11 Pro 10.0.26300 (64-bit) | Primary target. |
| CPU / GPU | Intel Core i5-10310U, 4 cores / 8 threads; Intel UHD integrated | Rendering is CPU-bound. |
| RAM | 7.8 GB | Render with concurrency 1–2 (D-015). |
| Disk C: | ~122 GB free | Enough. |
| PowerShell | Windows PowerShell 5.1 | Also used for TTS and DPAPI helpers. |
| FFmpeg | `%LOCALAPPDATA%\Microsoft\WinGet\Packages\Gyan.FFmpeg.Essentials_*` | Terminals opened before the install need restarting to see it. |
| Python | Not installed | Not needed (D-013). |
| Voices | SAPI: Microsoft David Desktop, Microsoft Zira Desktop | OneCore voices not reachable through System.Speech. |

## Known problems and risks

1. **Private lock on uploads (D-039).** The first upload will very likely be private even though unlisted is requested. This is expected; the tools report it.
2. **7-day login expiry — the app stays in "Testing" (owner decision 2026-12-03).** The "Publish app" button stayed disabled even with Branding filled, so the owner kept Testing mode. The owner's Gmail is added as the test user. **Every 7 days the owner runs `npm run creator -- youtube-login` again** (the tools say "login has expired" when it is due). Retry "Publish app" later if this becomes annoying.
3. **Token store is Windows-only** (DPAPI). Another OS or Windows user must run `youtube-login` itself. This is intended: logins never move between machines or accounts.
4. **Real API behaviour is untested.** All upload tests use a fake API. The first real upload is the acceptance test. Particular points to watch:
   - the resumable upload progress callback;
   - caption processing time;
   - `containsSyntheticMedia` being echoed by `videos.list`.
5. **Shorts thumbnails** cannot be set through the API; `render/poster.png` is for review only.
6. **Low RAM (7.8 GB)** — long-form 1080p (Phase 4) will be slow.
7. **Renders are git-ignored.** Another account must re-run `build-short`. Note that the approval code includes the video hash, so a re-rendered file needs a new preview.
8. **Fresh-clone render not yet verified.** The one-time Chrome Headless Shell download hit DNS failures, probably while the laptop slept. The download error is an uncaught crash, outside the 15-minute timeout. Retry on a stable connection with sleep disabled.
9. **Line endings:** `.gitattributes` uses `text=auto` (CRLF on Windows checkouts). Scripted exact-text edits must allow for `\r\n`.
10. **Visuals are simple** (kinetic text on a gradient). Richer templates are future work.

## Completed and tested

### Phase 0 (2026-12-02 / 03)
- Read-only machine inspection; D-011 to D-016 approved. FFmpeg and Node LTS installed and verified. Private GitHub repo created.

### Phase 1 (2026-12-03) — merged
- TypeScript single package; `creator` CLI; zod schemas; draft and publish gates; sample packages blocked; masked config; redacting logs; secret scan; skills and subagents.

### Phase 2 (2026-12-03) — merged
- Local Short pipeline: Windows voice, calibrated word timings, captions (SRT + burned-in), Remotion video, FFmpeg sound bed / compression / two-pass loudness, poster, automated checks.
- Pilot: 1080×1920, 26.87 s, −14.0 LUFS / −1.5 dBTP, 18 cues.
- Owner decisions recorded: Zira terms accepted, synthetic-media disclosure kept.

### Phase 3 (2026-12-03) — branch `phase-3-youtube`
- See "Phase 3 results" above.

## Files changed in Phase 3

New:
- `scripts/dpapi.ps1`
- `src/youtube/` (tokenStore, auth, api, session, publish, and tests)
- `src/publisher-mcp/index.ts`
- `.mcp.json`
- `docs/YOUTUBE_SETUP.md`

Updated:
- `package.json` / `package-lock.json` (3 dependencies)
- `src/cli/index.ts` (8 YouTube commands)
- `.claude/skills/publish-youtube/SKILL.md`
- `.claude/agents/publisher-operator.md`
- `README.md`
- `docs/DECISIONS.md` (D-031 to D-039)
- this file

## Setup state for the next session (no secrets)

- After cloning, run:
  1. `npm install`
  2. `npm run build`
  3. `npm run creator -- doctor`
  4. `npm run creator -- build-short pilot-short-01` (renders are not in Git)
- `.env.local` does not exist yet. The owner creates it (see `docs/YOUTUBE_SETUP.md`).
- Stored YouTube login: none (`%LOCALAPPDATA%\creator-publisher\youtube-oauth.bin` absent).
- Claude Code asks to approve the project MCP server `creator-publisher` from `.mcp.json`. It needs `dist/` built first.

## Next step

**Owner:** steps 1–3 of "Owner actions pending". Then tell Claude it is ready.

**Claude, after that:**
1. Run `youtube-channels` and confirm the channel with the owner.
2. Record the review answers.
3. Run `youtube-preview pilot-short-01` and show the whole preview.
4. Upload only after explicit approval of that exact preview.
5. Verify with `youtube-status`, commit `publish/youtube.json`, then merge `phase-3-youtube` to `main`.

**Phase 3 acceptance test:**
- Correct channel ID.
- Video ID and URL returned.
- Title, description, tags, made-for-kids and synthetic-media flags match the preview when read back through the API.
- An English caption track is listed.
- Privacy is `unlisted`, or `private` because of the documented audit lock.
- No public release.

## Notes

Do not record OAuth tokens, API keys, refresh tokens, passwords or browser session details in this file.
