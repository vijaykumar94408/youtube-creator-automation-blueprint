# Project state / cross-account handoff

**Last updated:** 2026-12-03
**Current phase:** Phase 1 — **complete, awaiting owner review** (branch `phase-1-skeleton`). Phase 0 complete. Phase 2 not started; it needs owner approval.

## Current status

| Area | State |
|---|---|
| Niche | Undecided (D-001). Use a neutral test subject only. |
| Machine inspection | Done 2026-12-02 (see below). |
| Dependencies installed by this project | FFmpeg 9.0.2 Essentials and Node.js 26.14.0 LTS (winget, 2026-12-03). npm (project-local): zod 4.6.7, commander 15.1.0; dev: typescript 7.0.2, vitest 5.1.2, @types/node 26.6.11. `npm audit`: 0 vulnerabilities. |
| Git repository | Private GitHub repo https://github.com/vijaykumar94408/youtube-creator-automation-blueprint (`origin`). `main` = Phase 0. Phase 1 work on branch `phase-1-skeleton`. |
| YouTube OAuth / Google Cloud project | Not configured. No credentials entered. |
| Instagram / Meta app | Not configured (Phase 5, optional). |
| Creator engine (TypeScript CLI) | Phase 1 shell built: `doctor`, `new`, `validate`, `list`. No rendering yet. |
| `creator-publisher` MCP | Not built. |
| Pilot Short | Not rendered. Planning package `content/projects/sample-pilot-short` exists (sample; can never be published). |
| Public publishing | Disabled by policy until explicit owner approval. |

## Phase 0 machine-readiness report (2026-12-02)

Inspected read-only with PowerShell. No software installed, no services registered.

| Item | Found | Notes |
|---|---|---|
| OS | Windows 11 Pro 10.0.26300 (64-bit) | Primary target, OK. |
| CPU | Intel Core i5-10310U, 4 cores / 8 threads | Laptop CPU. Rendering will be CPU-bound. |
| GPU | Intel UHD Graphics (integrated) | No discrete GPU. Plan for CPU rendering and CPU speech-to-text. |
| RAM | 7.8 GB total, ~1.1 GB free at inspection | **Main constraint.** Chrome, VS Code and Claude were open. |
| Disk C: | 122 GB free | Enough. |
| Power | Battery present (laptop) | Keep on mains power for renders. |
| PowerShell | Windows PowerShell 5.1; pwsh 7 not installed | 5.1 is enough. pwsh 7 is optional. |
| Execution policy | Bypass | Scripts can run. |
| Long paths | Enabled | Good for `node_modules`. |
| Git | 2.56.0 | Installed. Global user name configured. |
| GitHub CLI | gh 2.104.0 | Logged in by the owner as `vijaykumar94408` (2026-12-03). |
| Node.js | v20.20.0 at inspection → **v26.14.0 LTS** after upgrade (2026-12-03) | Upgraded per D-011. Single `node.exe` on PATH: `C:Program Files
odejs`. |
| npm | 11.10.1 | Installed. |
| TypeScript (global) | not installed | Not needed globally; will be a project dev dependency. |
| pnpm / yarn / bun | not installed | Not needed; use npm. |
| FFmpeg / ffprobe | not installed at inspection → **9.0.2 Essentials** installed 2026-12-03 | Installed per D-012 under `%LOCALAPPDATA%MicrosoftWinGetPackagesGyan.FFmpeg.Essentials_*`. winget adds `ffmpeg`/`ffprobe` aliases. Open a **new** terminal (or restart VS Code) to see the updated PATH. |
| Python | **not installed** | `python.exe` on PATH is only the Microsoft Store alias stub. Not needed if we use Node-only tools. |
| Chrome / Edge | Both installed | Remotion downloads its own Chrome Headless Shell into `node_modules`. |
| Java | Temurin 17 | Not needed by this project. |
| WSL | Not installed | Not needed. |
| Docker | Not installed | Not needed for MVP (only for optional self-hosted Postiz/n8n later). |
| winget | 1.29.380 | Available for later installs. |
| VS Code | Installed | — |
| Claude Code CLI | 2.1.323 | — |
| Local TTS voices | SAPI: David, Zira (en-US). OneCore: David, Mark, Zira (en-US), Heera, Ravi (en-IN) | Zero-install narration fallback. Robotic quality; usage rights must be confirmed. |
| ImageMagick, Piper, whisper | not installed | Optional; see proposed toolchain. |

## Zero-subscription toolchain (approved 2026-12-03; npm packages are installed in Phase 1)

| Need | Proposed free option | Install route | Cost / licence note |
|---|---|---|---|
| Media encode/probe | FFmpeg + ffprobe | `winget install Gyan.FFmpeg.Essentials` | Free (LGPL/GPL build). |
| Runtime | Node.js current LTS | `winget install OpenJS.NodeJS.LTS` (upgrade from 20) | Free. |
| Orchestration | TypeScript, tsx, zod, vitest | `npm install` (project-local) | Free (MIT). |
| Composition | Remotion (+ @remotion/cli, @remotion/renderer) | `npm install` (project-local) | Free licence for individuals / for-profit orgs of up to 3 people; automation allowed. Company licence needed above that; some organisation types need written permission. Re-check before scaling. |
| Narration v0 | Owner's own voice recording | None | Safest for rights; best quality. |
| Narration v1 | Windows SAPI/OneCore voices | None (built-in) | Free. Commercial-use terms for Microsoft voices must be confirmed. |
| Narration v2 (optional) | Piper TTS (standalone Windows binary) | Download, no Python | Engine is open source; **each voice has its own licence, and many are non-commercial**. Approve each voice separately. |
| Caption timing | whisper.cpp via `@remotion/install-whisper-cpp` | npm helper downloads binary + model | Free (MIT). CPU-only works; use tiny/base models on 8 GB RAM. Optional: for TTS we already know the script text. |
| YouTube upload | `googleapis` npm + YouTube Data API v3 | `npm install` + Google Cloud project (no billing) | Free within quota. |
| MCP server | `@modelcontextprotocol/sdk` | `npm install` | Free (MIT). |
| Thumbnails | Remotion still render (`renderStill`) | Same as Remotion | Free. No ImageMagick needed. |
| Music/SFX | Self-made, or assets with a recorded licence (e.g. YouTube Audio Library) | Manual | Record each asset in the rights manifest. |

## Known problems and risks found in Phase 0

1. **Low RAM (7.8 GB).** Remotion renders through headless Chrome. Plan: render with concurrency 1–2, close Chrome/VS Code during renders, render previews at 540p, and expect long-form 1080p renders to be slow.
2. ~~FFmpeg/ffprobe missing.~~ Resolved 2026-12-03.
3. ~~Node 20 end-of-life.~~ Resolved 2026-12-03 (Node 26.14.0 LTS).
4. ~~No GitHub remote.~~ Resolved 2026-12-03: private repository created and pushed.
5. **YouTube API audit restriction (must verify in Phase 3).** Google's YouTube API Services policy says videos uploaded by unaudited API projects created after 28 July 2020 are locked to **private**. If that still applies, the planned "unlisted" pilot upload would become private until the project passes a compliance audit. Phase 3 must check the current policy and plan the audit request.
6. **OAuth "Testing" mode.** An OAuth consent screen left in Testing status issues refresh tokens that expire after about 7 days. Expect to re-authorise, or move the app to production. Verify in Phase 3.
7. **Quota figures need re-verification.** `docs/RESEARCH_AND_LIMITATIONS.md` describes a separate 100/day `videos.insert` bucket. Re-check the live quota page in Phase 3.
8. **Shorts thumbnails.** `thumbnails.set` does not reliably control the Shorts feed cover. Treat thumbnails as long-form only.
9. **Synthetic-voice disclosure.** TTS narration may trigger YouTube's altered/synthetic content disclosure. Decide the disclosure policy per video in the rights manifest.
10. **Renders are gitignored** (`content/**/render/`, `audio/`). They will not travel with the repo. A second account must re-render or receive the files separately.
11. **Python Store stub on PATH** can confuse tools that call `python`. Avoid Python dependencies or install real Python deliberately.

## Completed and tested

### Phase 0 (2026-12-02 / 03)
- Read-only machine inspection; decisions D-011 to D-016 approved.
- FFmpeg 9.0.2 Essentials and Node.js 26.14.0 LTS installed and verified (2 s 1080×1920 H.264/AAC smoke test probed correctly).
- Local Git repo plus private GitHub repo created and pushed.

### Phase 1 (2026-12-03) — branch `phase-1-skeleton`
- TypeScript project (single package, D-017): `src/core` (config, logger, redaction, schemas, content-package checks, templates), `src/cli` (`creator`).
- Content schemas (zod) for `metadata.json`, `storyboard.json` and `rights-manifest.json`, with YouTube limits (title 100 characters, description 5000 bytes, tag budget, `publishAt` only with private).
- Two validation stages (D-019): `draft` and `publish`. The publish gate blocks: TODOs left, missing narration/captions/render/thumbnail, assets without commercial-use rights, incomplete human review, sample packages.
- Configuration from `.env.local` plus environment variables; credentials are only ever shown as "set (hidden)" / "not set".
- JSONL logs in `logs/` (git-ignored) with secret redaction.
- Secret scan `npm run check:secrets` (D-022). Tested: passes on the repo, and catches a planted fake Google secret and `APP_SECRET=...` line (including in a UTF-8-with-BOM file).
- 8 project skills (`.claude/skills/*/SKILL.md`) and 4 subagents (`.claude/agents/*.md`). Skills for unbuilt phases say "NOT BUILT YET".
- Sample package `content/projects/sample-pilot-short` (neutral desk-reset Short, 25 s, 5 scenes).

**Phase 1 acceptance test results (2026-12-03):**
| Check | Result |
|---|---|
| `npm install` / `npm run build` | Clean (0 vulnerabilities, 0 TypeScript errors) |
| `npm run creator -- --help` | Works; lists doctor, new, validate, list |
| `npm run creator -- doctor` | Node 26.14.0, FFmpeg 9.0.2, ffprobe 9.0.2, Git 2.56.0 all OK |
| Sample package passes schema validation | `validate sample-pilot-short` → PASS (draft). `--stage publish` → FAIL with 13 expected errors (sample, no media, no review) |
| `npm test` | 36 tests passed in 4 files |
| No secrets in Git | `npm run check:secrets` passed |

## Files changed

- 2026-12-02: `docs/PROJECT_STATE.md`, `docs/DECISIONS.md`.
- 2026-12-03 (Phase 0): `.gitattributes` (new), `docs/DECISIONS.md`, `docs/PROJECT_STATE.md`.
- 2026-12-03 (Phase 1): new `package.json`, `package-lock.json`, `tsconfig.json`, `src/**`, `scripts/check-secrets.mjs`, `content/projects/sample-pilot-short/*`, `.claude/skills/*/SKILL.md`, `.claude/agents/*.md`. Updated: `README.md` (setup, commands, layout), `.env.example` (redirect URI placeholder that would fail validation replaced with an empty value plus a comment; `CREATOR_LOG_DIR` added), `.mcp.json.example` (path → `dist/publisher-mcp/index.js`), `.gitignore` (narration audio files), `content/_template/README.md`, `.claude/skills/README.md`, `.claude/agents/README.md`, `docs/DECISIONS.md` (D-017 to D-022), this file.

## Setup state for the next session (no secrets)

- After cloning: `npm install`, `npm run build`, `npm run creator -- doctor`.
- `.env.local`: does not exist yet (not needed until Phase 3).
- Terminals opened before the FFmpeg install may not see `ffmpeg` on PATH — open a new one.

## Next step

**Owner:** review Phase 1, then approve merging `phase-1-skeleton` into `main` and starting Phase 2.

**Phase 2 (needs approval):** install Remotion (project-local; it downloads Chrome Headless Shell, about 100 MB+), build the 1080×1920 composition from `storyboard.json`, narration (D-014 — the owner chooses: record their own voice or use a Windows voice), `captions.srt` and burned-in captions, a 540p preview, then the final render and ffprobe checks for one pilot Short. Use a new non-sample package (e.g. `pilot-short-01`).

**Phase 2 acceptance test:** MP4 plays on Windows; ffprobe reports 1080×1920 H.264 + AAC; subtitles match narration; rights manifest complete; owner approves the preview.

## Notes

Do not record OAuth tokens, API keys, refresh tokens, passwords or browser session details in this file.
