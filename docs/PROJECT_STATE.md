# Project state / cross-account handoff

**Last updated:** 2026-12-07 (night). **Latest summary:** see "2026-12-07 evening: round-1 remakes and the knowledge system (D-070, D-071)" just before "Next step", then the two sections before it. Branch `phase-4-test-and-learn`.

**Earlier summary (2026-12-03):** Phase 3 + 3b — **complete (2026-12-03)**. Phase 3: first real upload done and verified. Phase 3b: public / visibility / schedule options (D-040 to D-042). Both merged to `main`. **Now: Phase 4 "test & learn"** (D-047, branch `phase-4-test-and-learn`): multi-language Shorts, better visuals, batch review, analytics reports. **Done so far (2026-12-03):** Hindi voices installed; Piper and the Telugu voices installed; multi-language narrator (`src/audio/narrator.ts`); Devanagari and Telugu fonts; voice-credit check; Telugu sample render (`sample-te-short`) passes all checks and the glyphs were checked by eye; 81 tests. **Still waiting on the owner:** enable the YouTube Analytics API, and download Audio Library music. **Next for Claude:** better visuals and hooks, the batch flow, music mixing, the analytics report, then the round-1 batch of Shorts.

**Working mode (D-023):** the owner asked Claude to work autonomously. Stop only for OAuth/account sign-in, credentials, any platform upload/publish/schedule/delete, or paid services.

## Current status

| Area | State |
|---|---|
| Channel topic | **Decided 2026-12-03 (D-043):** "Learn one useful thing in under 60 seconds", with 4 test series in English, Hindi and Telugu. Plan and rules: `docs/GROWTH_TEST_PLAN.md`. |
| Tools on this machine | Node.js 26.14.0 LTS, FFmpeg/ffprobe 9.0.2 Essentials, Git 2.56.0, gh 2.104.0 (logged in as `vijaykumar94408`). |
| npm packages | zod 4.6.7, commander 15.1.0, remotion / @remotion/* 4.0.548, react / react-dom 19.3.1, @fontsource/inter 5.3.0, **@googleapis/youtube 40.1.0, google-auth-library 11.3.4, @modelcontextprotocol/sdk 1.32.2**; dev: typescript 7.0.2, vitest 5.1.2. Override: ws 8.23.1 (D-029). `npm audit`: 0 vulnerabilities. |
| Git | Private repo https://github.com/vijaykumar94408/youtube-creator-automation-blueprint. `main` includes Phases 0–3b (branches `phase-3-youtube` and `phase-3b-public-schedule` merged). |
| Creator CLI | `doctor`, `new`, `validate`, `list`, `voices`, `build-short`, `youtube-login`, `youtube-logout`, `youtube-channels`, `youtube-preview`, `youtube-upload`, `youtube-status`, `youtube-visibility`, `youtube-captions`, `youtube-thumbnail`. |
| `creator-publisher` MCP | Built (`src/publisher-mcp/index.ts`, registered in `.mcp.json`). 9 tools (Phase 3b added `youtube_prepare_visibility_change` and `youtube_set_visibility`). Uses the owner's stored login. |
| YouTube OAuth / Google Cloud | **Done.** Project `creator-publisher` created, YouTube Data API v3 enabled, consent screen External in **Testing** with the owner as test user (Publish app disabled, see risk 2). Desktop client created; owner filled `.env.local`. **Signed in 2026-12-03**: both scopes granted, login stored encrypted (DPAPI). Channel: **LEARNwithVIAN** (`UCILCkgkKE0UvOCqHz_P2UMA`, @learnwithvian), verified with `youtube-channels`. Note: PowerShell blocks `npm.ps1` on this machine; use `npm.cmd run creator -- ...` in the owner's terminal. |
| Pilot Short | `content/projects/pilot-short-01/render/short.mp4`, 26.87 s, automated checks PASS. Owner accepted the Zira voice terms and kept the synthetic-media disclosure (`true`). Owner review recorded 2026-12-03 (reviewer "Channel owner (LEARNwithVIAN)"); publish gate PASS; `targetChannelId` locked to UCILCkgkKE0UvOCqHz_P2UMA. Owner feedback: "not much interesting" — future videos need stronger hooks and visuals. |
| Uploads done | **pilot-short-01** → https://www.youtube.com/watch?v=Pr-ZelGvV08 (LEARNwithVIAN, **unlisted**, uploaded 2026-12-03 13:58 UTC, approval code 8213-0746-7412, uploaded English caption track serving; YouTube later added its own automatic [asr] track). **Owner changed it to Public in YouTube Studio** (API shows privacy public, processing succeeded, 27 s; checked 2026-12-03). The API response has no containsSyntheticMedia field, so the AI label cannot be confirmed by API; owner could not find "Altered content" in Studio. Record: `content/projects/pilot-short-01/publish/youtube.json`. |
| Instagram / Meta | Not configured (Phase 5, optional). |
| Public publishing / scheduling | Supported since Phase 3b (D-040), each only with the owner's approval code for that exact video, privacy and time. Live preview checked against the pilot: correctly refuses "already public" and scheduling a published video. Applying a change has been tested only with the fake API so far. |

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
| **Real upload to YouTube (acceptance test)** | **PASS** 2026-12-03. Read back via API: channel UCILCkgkKE0UvOCqHz_P2UMA, title/description/all 4 tags match, privacy **unlisted** (no private lock happened), madeForKids false, caption track `en` serving. `containsSyntheticMedia` is not echoed by videos.list, so the disclosure must be confirmed by eye in YouTube Studio |

## Owner actions pending (in order)

Google setup, sign-in, pilot review and the first upload were all completed on 2026-12-03.

1. In YouTube Studio, open the pilot video → **Details → Show more → Altered content** and confirm it says **Yes**. The API does not echo this flag back.
2. Decide whether to make the pilot Public. Do this yourself in YouTube Studio; Claude's tools cannot do it.
3. Choose the channel niche (D-001). The owner showed interest in study-motivation Shorts for students, but **no niche has been decided**.
4. Every 7 days, run `npm.cmd run creator -- youtube-login` (Testing mode).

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

1. **Private lock on uploads (D-039).** Did NOT happen for the first upload (stayed unlisted). Keep watching: Google may still apply it to later uploads until the project is audited.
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
  4. Voice engines (git-ignored `tools/`, install once per machine):
     - Telugu: `powershell -ExecutionPolicy Bypass -File scripts\setup-piper.ps1`
     - English (Kokoro): `powershell -ExecutionPolicy Bypass -File scripts\setup-kokoro.ps1`
     - Hindi: the Windows hi-IN speech capability (needs an elevated install; see D-049)
  5. `npm run creator -- build-short pilot-short-01` (renders are not in Git)
- `.env.local` exists on the owner's machine only (not in Git). On a new machine the owner recreates it (see `docs/YOUTUBE_SETUP.md`).
- The YouTube login is stored encrypted at `%LOCALAPPDATA%\creator-publisher\youtube-oauth.bin` on the owner's machine. The app is in Testing mode, so the owner runs `npm.cmd run creator -- youtube-login` again every 7 days.
- Claude Code asks to approve the project MCP server `creator-publisher` from `.mcp.json`. It needs `dist/` built first.

## Phase 4 progress (branch `phase-4-test-and-learn`)

Done and tested (2026-12-03):
- Voices:
  - Kokoro-82M is the default English voice (`kokoro:af_heart`, D-053). Commit c65ebc7. The English preview of `sample-pilot-short` was rendered with it and the automated checks passed.
  - Windows OneCore Hindi voices are in use.
  - Piper Telugu voices are in use, with a required description credit (D-050).
- Noto Sans Devanagari and Noto Sans Telugu caption fonts.
- 81 tests pass.
- Music: 12 Audio Library tracks marked "Attribution not required" are listed in `assets/music/tracks.json` (D-057).
- Analytics:
  - The YouTube Analytics API was enabled.
  - The owner signed in again on 2026-12-03 and granted all 3 scopes, including `yt-analytics.readonly` (D-056).
  - A read-only test report (views, watch time, average % viewed, subscribers gained) returned the correct columns and 0 rows. Analytics data arrives 2–3 days late.
- The channel's display name now reads "with@VIJAYKUMAR" in the API. The channel ID (UCILCkgkKE0UvOCqHz_P2UMA) and handle (@learnwithvian) are unchanged, and uploads are locked by ID.

### Round 1 uploaded (2026-12-05)

- **Build:**
  - Music now plays under the voice (`storyboard.music`, `src/audio/music.ts`).
  - The `trend-scan` command was added. The first report is `docs/reports/trends-2026-12-03.md` and used about 1,011 units.
- **Review and approval:**
  - Owner review: "All 4 are fine".
  - The owner first chose public, then at the final check chose **"Upload as unlisted instead"**.
- **Uploads:** all 4 to UCILCkgkKE0UvOCqHz_P2UMA as **unlisted**, with captions uploaded and serving. Records are in each package's `publish/youtube.json`.

| Package | Language | Video |
|---|---|---|
| r1-en-sky-blue | en (Kokoro af_heart) | https://www.youtube.com/watch?v=5l1s0co_jqU |
| r1-en-octopus-hearts | en (Kokoro am_michael) | https://www.youtube.com/watch?v=GYr7MvCR4IA |
| r1-hi-test-yourself | hi (Kalpana) | https://www.youtube.com/watch?v=hVoqIQCtdiE |
| r1-te-two-minute-rule | te (Piper padmavathi) | https://www.youtube.com/watch?v=25tSO7PfvVc |

- **Making them public:** use `youtube-visibility <id> --privacy public`. It shows a preview and needs an approval code, or the owner can do it in Studio.
- **Re-login:** the login expires about 2026-12-10 (Testing mode). Run `youtube-login` again then.

### 2026-12-05: owner architecture merged, pictures added

- **Owner's branch merged:** `architecture-upgrade-2026-12` was merged up to 761307a, with fixes (D-059). The community MCP servers are left out by owner choice. The broken `.gitignore` rename was not merged.
- **Quota facts verified (D-060):** uploads have their own 100/day bucket, so the 4-Shorts limit is gone. Unaudited uploads are no longer locked to private.
- **Scene pictures (D-061):** Pixabay photos plus Cloudflare FLUX AI pictures, with zoom/pan motion and per-video colour themes. Tested by rendering the local sample `sample-visual-test` (sample only; its pictures are Windows wallpapers and are never published).
- **Waiting on the owner:** the API keys. The owner creates a free Pixabay key and a free Cloudflare account (`docs/IMAGES_SETUP.md`) and puts them in `.env.local`. Then render `r2-en-octopus-hearts` (octopus v2 with real photos) for review.

### 2026-12-05 evening: owner review and quality upgrade (D-065, D-066)

**Built and tested** (97 unit tests pass):
- **Satisfying loop Shorts** `r2-sat-bounce-01/02/03`, made with `build-loop`.
  - All 3 were rendered at full quality and passed the automated checks.
  - The owner reviewed them and said the ball **did not fill the circle fully**.
  - Fixed: the ball now eases to the centre and grows to touch the ring all round (`src/core/bounce.ts`, with a test). Checked on the bounce-02 preview.
  - The full 1080p renders must be redone: they still show the old ending.
  - **Not uploaded.** The owner chose **unlisted first** for these Shorts.
- **Study timer videos** (`build-timer`, D-065): FFmpeg-only Pomodoro video.
  - Package `study-timer-2h-pomodoro` (25/5 × 4, 2:00:00), with thumbnail, chapters and captions, in the new "Study & Focus Timers" playlist.
  - A 40 s preview was checked by eye (countdown, FOCUS label, session text).
  - Full encode **not done yet**: it waits for the 5-hour encode. After it, check frames at 25:00 (BREAK) and 30:00 (Focus 2).
- **Owner quality feedback (D-066).** The owner said:
  - the round-1 voices and sound were poor;
  - the Shorts look like "basic templates", not current YouTube/Instagram videos;
  - they want AI photos and videos.
- **Owner decisions:**
  - free local voices (AI4Bharat Indic Parler-TTS for Hindi/Telugu, Kokoro for English);
  - free AI pictures (Cloudflare FLUX) plus a few AI clips (Hugging Face ZeroGPU, about 5 GPU-min/day);
  - keep the 4 round-1 Shorts unlisted and remake them; nothing is deleted.
- **Upgrade part 1 done** (commit 3c9ce80):
  - music ducks under the voice (sidechain);
  - code-made "whoosh" at each scene change (`src/audio/sfx.ts`);
  - trend-style captions: 3 words, heavy uppercase, black outline, the spoken word pops in the accent colour;
  - `parler:` voice engine (`scripts/indic_parler_runner.py`, `scripts/setup-indic-tts.ps1`);
  - `HF_TOKEN` setting.
- **Python 3.11** installed (winget, user scope). The venv is in git-ignored `tools/indic-tts/venv` (CPU torch plus parler-tts).
- Research reports (2026-12-05, from sub-agents; summarised in D-066):
  - Shorts production specs: hook in 1 s, a cut every 2-3 s, music 20+ dB under the voice, 3-5 SFX per 30 s, 20-35 s length, and each simulation needs a different mechanic, not just new colours;
  - free AI image/video options;
  - free natural TTS.

**5-hour device test video:**
- `render/long.mp4` is still encoding (very slow; the laptop slept).
- After it finishes: verify it, then get the owner's review, then the preview, then the owner's final yes, then upload (public, owner choice), then the playlist.

**Owner actions now (in order):**
1. Create the free accounts and put the keys in `.env.local` (`docs/IMAGES_SETUP.md` sections 1-3):
   - Pixabay key;
   - Cloudflare account ID and token;
   - Hugging Face read token, after accepting the ai4bharat/indic-parler-tts terms.
2. Then Claude runs `scripts/setup-indic-tts.ps1` (downloads 3.8 GB), makes Hindi/Telugu voice samples for the owner to choose from, and renders the octopus v2 Short with AI pictures for review.

## 2026-12-06 / 07: sound fixes, uploads (D-067, D-068)

**Voices (D-067):** Indic Parler was far too slow on this laptop, and the owner chose to keep the existing voices: Kokoro (English), Windows OneCore (Hindi), Piper (Telugu). No voice cloning.

**Sound (D-068):**
- Transition sounds are off; the owner disliked both the "shh" whoosh and the "ting" blip.
- Narration now has a de-esser and an 11 kHz low-pass.
- Study timers may sit between -18 and -13 LUFS.

**Bounce Shorts:**
- The ball now fills the whole circle at the end (`FILL_FRAMES` in `src/core/bounce.ts`).
- The owner reviewed all 3 (2026-12-06).

**Pictures:**
- Pixabay supports an exact `id` in the storyboard and retries on HTTP 429.
- A scene can have up to 3 extra pictures (`moreImages`), with a cut between them.

**Uploads (each with a preview, an approval code and the owner's yes; unlisted unless noted):**

| Package | Video | Notes |
|---|---|---|
| device-test-5h | https://www.youtube.com/watch?v=6ttvtyoyXEU | **public** (owner choice), captions and thumbnail, playlist "Device Test Videos" |
| r2-sat-bounce-01 | https://www.youtube.com/watch?v=fT2PBMijGIM | unlisted |
| r2-sat-bounce-02 | https://www.youtube.com/watch?v=8uP2cD1Y44I | unlisted |
| r2-sat-bounce-03 | https://www.youtube.com/watch?v=j2SPA2Wd4OA | unlisted |
| study-timer-2h-pomodoro | https://www.youtube.com/watch?v=9BnYNslsxx0 | unlisted, 2:00:00, captions and thumbnail set; uploaded 2026-12-07 (code 4291-7DBC-A60F) |
| r2-en-octopus-hearts (v2) | https://www.youtube.com/watch?v=sfW6_jBUbvc | unlisted, AI pictures, synthetic-media disclosure requested; uploaded 2026-12-07 (code EEDF-FBB8-F2D7) |

- The API does not report the disclosure flag back. The owner should check "Altered or synthetic content" on the octopus Short in YouTube Studio.
- Playlists: only "Device Test Videos" and "Quick Life Skills" exist. The playlist step skips videos that are not public, so the unlisted uploads are not in playlists yet.

**Open items:**
- Owner: rotate the Pixabay key, the Cloudflare token and the Hugging Face token (they were pasted into chat once), then enter the new ones in `.env.local` only.
- Owner: in Studio, confirm the AI label on the octopus Short. Then decide which unlisted videos go public; each needs its own approval code.
- Claude: remake the round-1 Shorts (sky blue in English; Hindi and Telugu with better visuals) in the new style.
- Claude: pull analytics at 48 h and 7 d after the uploads.
- OAuth is in Testing mode, so the login expires about 7 days after sign-in; expect a re-login around 2026-12-10.

## 2026-12-07: reference-video analysis (D-069)

**Built and tested:**
- `src/analysis/`: frames.ts, analyse.ts, knowledge.ts, report.ts, references.ts, worker.ts.
- `scripts/video_analysis_worker.py`, `scripts/setup-video-analysis.ps1` and `scripts/video-analysis-requirements.txt`.
- Skill `.claude/skills/analyse-reference`.
- CLI `refs-analyse`, `refs-watch` and `refs-list`; `doctor` shows whether the analysis tools are installed.
- 11 new tests.

**Setup state:**
- `tools/video-analysis/venv` (faster-whisper 1.2.1, rapidocr-onnxruntime 1.4.4) and the Whisper base/small models are installed (about 1.1 GB). Setup self-test passed (OCR read "npm run build").
- A new machine runs `scripts\setup-video-analysis.ps1` once.

**Real runs:**
- `references/style-reference-short.mp4` (a copy of the owner's style reference, a Thai candle Short):
  - 12 frames, 0 scene cuts (one continuous shot; the safety interval covered it);
  - Thai speech detected; the OCR cannot read Thai, and the report says so;
  - 88 s with base, 140 s with small.
- A temporary test on our own octopus Short (English), deleted afterwards:
  - 16 frames, 6 cuts;
  - near-exact transcript; burned-in captions detected;
  - 31 s.
- Side finding: our octopus Short averages 3.7 s per shot, slower than the 2-3 s spec.

**Known limits:**
- OCR reads Latin and Chinese only.
- Thai/Indic speech accuracy is weak on `small`.
- Tools and steps are found with keyword rules; Claude checks them using the skill.

## 2026-12-07 evening: round-1 remakes and the knowledge system (D-070, D-071)

**Round-1 remakes (D-066).** These are new packages; the old round-1 videos stay unlisted and nothing was deleted.

| Package | Language | Render (git-ignored) | Checks |
|---|---|---|---|
| `r2-en-sky-blue` | English (Kokoro) | `render/short.mp4`, 35.50 s | PASS, -14.0 LUFS, -1.3 dBTP |
| `r2-hi-test-yourself` | Hindi (OneCore Kalpana) | `render/short.mp4`, 33.23 s | PASS, -14.0 LUFS, -1.5 dBTP |
| `r2-te-two-minute-rule` | Telugu (Piper padmavathi) | `render/short.mp4`, 31.70 s | PASS, -14.0 LUFS, -1.7 dBTP |

- Pictures: Pixabay photos picked by exact id after looking at contact sheets, plus FLUX AI pictures where no photo fitted (hi: research, research-2, research-3; te: rule-2). Every picture was checked by eye. Bad picks were replaced: a skeleton statue, a blindfolded man, an orange cloud for "blue sky", and AI pictures with garbled text.
- Metadata: unlisted, `containsSyntheticMedia: true`, AI-picture disclosure in the description.
- Captions were checked at 1/9/17/25 s in all 3 scripts.
- Fonts: weight 900 added for Inter, Noto Devanagari and Noto Telugu.
- Pixabay: HTTP 429 is retried 5 times (5 s to 100 s waits) for search, id lookup and download; a test covers it.
- **Waiting for:** the owner's review of the 3 renders. After that: review recorded → preview → approval code → owner yes → unlisted upload.

**Owner plans (D-070):** `docs/BACKLOG.md` B-1 (channel 1 is evergreen-first) and B-2 (a second YouTube channel and Instagram account for world news). Not started.

**Knowledge system (D-071), built and tested:**
- `src/analysis/ingest.ts`: `references/` takes videos, audio, screenshots, PDFs (scanned pages OCR'd), notes and links (`references/links.txt`). `refs-analyse`/`refs-watch`/`refs-list` handle all of them.
- `src/knowledge/kb.ts` + `knowledge/kb.json`: knowledge base with 29 seeded entries, duplicate check, merge, Markdown views. CLI `kb-add`, `kb-list`, `kb-set`, `kb-dupes`, `kb-merge`, `kb-render`.
- Agents `tech-researcher` and `opportunity-evaluator`, skill `knowledge-loop`.
- ARCHITECTURE §11 (multi-business design from the owner's diagram), BACKLOG B-4 (other businesses, each needs owner approval).
- Venv additions: pypdf 7.3.0, pypdfium2 5.15.2 (`scripts/video-analysis-requirements.txt`).
- `.gitignore`: reference audio, pictures and PDFs stay local like the videos.
- 11 new tests (ingest 7, KB 4).
- End-to-end runs on test inputs (deleted afterwards):
  - text note: tools, price and integration lines found;
  - screenshot: Canva, Midjourney, its $10/month price, an npm command and a licence risk found;
  - scanned PDF: OCR'd, price and policy lines found;
  - web page: FFmpeg "about" page, 429 words;
  - YouTube link (our own video): title and channel via oEmbed;
  - the watcher picked up a new note within seconds;
  - `kb-add` refused a near-duplicate (77% similar to KB-0001).
- Known limit: RapidOCR sometimes drops spaces in big headline text, so a tool name can be missed there; the Expert notes step catches it.

## 2026-12-07 night: faster Shorts, spotlight, step bar, two new references (D-072, D-073)

**Built and tested (133 tests):**
- `src/pipeline/shots.ts`: a shot planner (a new shot at least every 2.6 s, cuts on spoken words, punch-in cuts when a scene has too few pictures), a pace summary, and spotlight timing.
- Spotlight: storyboard `spotlight` with word and x/y. It renders as `SpotlightZoom` + `SpotlightVignette` in `src/video/components.tsx`.
- Voice pace (owner: "the voice has lag"):
  - Shorts default to rate +4 (first +2; the owner said it was still slow); a package can set `voiceRate`.
  - Every clip is trimmed of engine silence.
  - Piper sentence pauses are 0.12 s.
  - Gaps between scenes are about 0.22 s, with a 0.7 s hold at the end.
- Step bar (D-073): storyboard `steps` + scene `step`, rendered by `StepBar`. Checked on stills; not used in a real Short yet.
- `build-short` prints the pace and where each spotlight lands.

**Re-rendered remakes (all automated checks PASS, not uploaded, waiting for owner review):**

| Package | Before | Now | Shots | Spotlight |
|---|---|---|---|---|
| `r2-te-two-minute-rule` | 31.7 s | 22.4 s | 12, average 1.87 s | "వెంటనే" on the smiling-man picture (face) |
| `r2-en-sky-blue` | 35.5 s | 24.1 s | 14, average 1.72 s | "eyes" on the eye picture |
| `r2-hi-test-yourself` | 33.2 s | 20.1 s | 12, average 1.67 s | "ज़्यादा" on the light-bulb picture |

The owner had already said the Telugu one "is good" apart from the slow voice.

**Uploaded unlisted (2026-12-07, owner approved each approval code):**
- Review: the owner wrote "review done" and asked Claude to record the review in the files.
- Uploads:
  - `r2-te-two-minute-rule` → https://www.youtube.com/watch?v=8C0KCHrtjzs (code CC55-504E-D43B);
  - `r2-en-sky-blue` → https://www.youtube.com/watch?v=L7wl1wu7t9g (code A495-4F6E-4E42);
  - `r2-hi-test-yourself` → https://www.youtube.com/watch?v=A97I0C8l8Jw (code 84FC-97A5-EB1A).
- All three: privacy unlisted, captions uploaded and serving, processing when checked. The synthetic-content flag is "not reported" by the API (as before), so check it in Studio.
- The channel display name now reads "with@VIJAYKUMAR" (handle @learnwithvian, same id). The owner may rename it in Studio; Claude suggested "Learn with Vian".

**Channel branding (owner request):**
- Banner "Learn with Vijay" and watermark "VK", made from code (`src/video/Branding.tsx`, files in `assets/branding/`).
- The owner uploaded the banner in Studio on 2026-12-07; the watermark upload is still to be confirmed.
- Channel description text was given in chat (entertainment, motivation, information, education; EN/HI/TE).
- The owner may rename the channel to "Learn with Vijay"; the handle is still @learnwithvian.

**New references:**
- `Video-21347.mp4`: an AI kids-cartoon "passive income" tutorial (Claude prompt → Picsart Flow). Learn the format only; the method itself is risky (made-for-kids rules, copying a channel, repetitive AI content).
- `Video-99571.mp4`: a Telugu "AI video editor with Claude Code" tutorial (HyperFrames, FFmpeg, Whisper, yt-dlp). Whisper `base` garbled the Telugu speech, so re-run it with `--model small --language te` when RAM is free.
- Expert notes are in both reports. KB entries KB-0030 to KB-0037 were added; KB-0017, KB-0019 and KB-0030 are implemented.

## Next step

1. **Done:** the 3 re-rendered Shorts are uploaded unlisted (links in the "night" section). Owner: check the AI label in Studio, then decide whether to make them public (that needs a visibility preview and code). Then Claude records the review, shows the upload preview and approval code, and uploads unlisted only after the owner's yes.
2. **Owner:** add references (videos, screenshots, PDFs, notes or links) to `references/`, then ask Claude "learn from my references" (skill `knowledge-loop`).
3. **Claude, next improvements in the KB** (each one small, no cost): `kb-list --status new --type improvement`.
4. **Owner decisions (backlog):** B-1 evergreen idea bank (can start any time); B-2 news channel (needs the owner's answers listed there); B-4 other businesses (evaluate first with `opportunity-evaluator`).
5. Still pending from before: the owner checks the AI label on the octopus Short (sfW6_jBUbvc) in Studio; rotate the API keys that were pasted in chat earlier (they are only in `.env.local`); YouTube login renewal is due around 2026-12-10 (Testing-mode tokens expire after 7 days).

**Acceptance test for D-071:** drop a screenshot or PDF into `references/`, run `refs-analyse`, and get a report with tools/prices/risks and their locations; `kb-add` of a near-duplicate is refused; `npm.cmd run verify` passes.

Owner actions:
- ~~Enable the YouTube Analytics API~~ (done 2026-12-03).
- ~~Download Audio Library tracks~~ (done 2026-12-03, 12 tracks).

**Phase 3 acceptance test (PASSED 2026-12-03, except the disclosure flag, which must be checked by eye in Studio):**
- Correct channel ID.
- Video ID and URL returned.
- Title, description, tags, made-for-kids and synthetic-media flags match the preview when read back through the API.
- An English caption track is listed.
- Privacy is `unlisted`, or `private` because of the documented audit lock.
- No public release.

## Notes

Do not record OAuth tokens, API keys, refresh tokens, passwords or browser session details in this file.
