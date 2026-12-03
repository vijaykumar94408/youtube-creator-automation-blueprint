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
