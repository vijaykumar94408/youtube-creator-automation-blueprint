# Project state / cross-account handoff

**Last updated:** 2026-12-03
**Current phase:** Phase 0 — **complete** (owner approved D-011 to D-016 on 2026-12-03). Phase 1 not started; it needs owner approval.

## Current status

| Area | State |
|---|---|
| Niche | Undecided (D-001). Use a neutral test subject only. |
| Machine inspection | Done 2026-12-02 (see below). |
| Dependencies installed by this project | FFmpeg 9.0.2 Essentials and Node.js 26.14.0 LTS (via winget, 2026-12-03). No npm packages yet. |
| Git repository | Local repo initialised on branch `main` (2026-12-03). **No GitHub remote yet**: `gh` is not logged in. |
| YouTube OAuth / Google Cloud project | Not configured. No credentials entered. |
| Instagram / Meta app | Not configured (Phase 5, optional). |
| Creator engine (TypeScript CLI) | Not built. |
| `creator-publisher` MCP | Not built. |
| Pilot Short | Not created. |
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
| GitHub CLI | gh 2.104.0 | Installed. **Not logged in** (checked 2026-12-03). |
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
4. **No GitHub remote yet.** Local Git repo exists. Creating the private GitHub repository needs the owner to run `gh auth login` in their own terminal first.
5. **YouTube API audit restriction (must verify in Phase 3).** Google's YouTube API Services policy says videos uploaded by unaudited API projects created after 28 July 2020 are locked to **private**. If that still applies, the planned "unlisted" pilot upload would become private until the project passes a compliance audit. Phase 3 must check the current policy and plan the audit request.
6. **OAuth "Testing" mode.** An OAuth consent screen left in Testing status issues refresh tokens that expire after about 7 days. Expect to re-authorise, or move the app to production. Verify in Phase 3.
7. **Quota figures need re-verification.** `docs/RESEARCH_AND_LIMITATIONS.md` describes a separate 100/day `videos.insert` bucket. Re-check the live quota page in Phase 3.
8. **Shorts thumbnails.** `thumbnails.set` does not reliably control the Shorts feed cover. Treat thumbnails as long-form only.
9. **Synthetic-voice disclosure.** TTS narration may trigger YouTube's altered/synthetic content disclosure. Decide the disclosure policy per video in the rights manifest.
10. **Renders are gitignored** (`content/**/render/`, `audio/`). They will not travel with the repo. A second account must re-render or receive the files separately.
11. **Python Store stub on PATH** can confuse tools that call `python`. Avoid Python dependencies or install real Python deliberately.

## Completed and tested

- Architecture blueprint documented (`ARCHITECTURE.md`, `BUILD_ROADMAP.md`, `docs/*`).
- Phase 0 read-only inspection completed (2026-12-02).
- Phase 0 decisions D-011 to D-016 approved by the owner (2026-12-03).
- Local Git repo initialised on `main`; `.gitattributes` added (line endings, media as binary). Verified `.env.local`, `content/**/render/` and `.claude/settings.local.json` are ignored.
- FFmpeg 9.0.2 Essentials installed and verified: `ffmpeg -version` and `ffprobe -version` OK.
- Node.js 26.14.0 LTS installed and verified; npm 11.10.1.
- Smoke test passed: FFmpeg rendered a 2 s 1080×1920 H.264/AAC 30 fps test clip (outside the repo); ffprobe reported h264 1080×1920 30/1, aac, duration 2.000000; Node spawned ffprobe successfully.

## Files changed

- 2026-12-02: `docs/PROJECT_STATE.md` (Phase 0 report), `docs/DECISIONS.md` (D-011 to D-016 proposed).
- 2026-12-03: `.gitattributes` (new), `docs/DECISIONS.md` (D-011 to D-016 accepted), `docs/PROJECT_STATE.md` (this update).

## Next step

**Owner action (optional, for cross-account handoff):** in your own PowerShell window run `gh auth login`, sign in in the browser, then tell Claude to create the private GitHub repository and push.

**Then Phase 1 (needs owner approval to start):** create the TypeScript workspace and CLI shell, content schema with validation, logger, project skills/subagents.

**Phase 1 acceptance test:** `npm install` and `npm run build` are clean, `creator --help` works, a sample content package passes schema validation, and no secrets are in Git.

## Notes

Do not record OAuth tokens, API keys, refresh tokens, passwords or browser session details in this file.
