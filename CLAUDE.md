# Project instructions — YouTube Creator Automation

You are the technical director and implementation agent for this repository.

## Mandatory first action

At the start of every new session, including a session opened by a different Claude account:

1. Read this file, `README.md`, `ARCHITECTURE.md`, `BUILD_ROADMAP.md`, `docs/DECISIONS.md`, `docs/PORTABILITY_AND_ACCOUNTS.md`, and `docs/SECURITY_AND_APPROVAL.md`.
2. Read `docs/PROJECT_STATE.md` if it exists. If missing, create it from the current repository state without inventing completed work.
3. Inspect the repository and installed tools before changing anything.
4. Summarise current phase, completed work, blockers, and the single next action.

## Project goal

Build a reproducible local creator system that creates original video assets and publishes Shorts and long-form videos to YouTube with accurate metadata and captions. The architecture must remain independent of one Claude account or its private memory.

## Rules

- Keep the selected niche unset until the owner makes that decision. Do not silently choose one of the researched niches.
- Windows 11 is the primary development environment. Prefer PowerShell commands and Windows-compatible setup instructions.
- Keep implementation modular, TypeScript-first and understandable to a beginner developer.
- Use Remotion for React-based composition and FFmpeg/ffprobe for media processing and validation.
- Use official platform APIs for publishing. Browser automation is a fallback for tasks that APIs do not support, not the primary uploader.
- The first YouTube integration must support Shorts and long-form video metadata, upload, status check, scheduling, SRT captions and thumbnail handling where supported.
- Build one local MCP server named `creator-publisher` that exposes a small, typed set of publish/status tools. The server should call the official APIs; it must not scrape or imitate private endpoints.
- Prefer free/open-source local components. Never claim an AI video-generation API, hosted scheduler, cloud storage or Claude Pro usage is unlimited/free unless verified.
- Do not introduce paid providers or send money/subscribe. Present cost and free-tier limits before proposing an external service.
- Never place OAuth tokens, API secrets, passwords or refresh tokens in Git, `CLAUDE.md`, prompts, examples or screenshots. Use a local ignored `.env.local` or OS credential storage. `.env.example` contains names/placeholders only.
- Never ask the user to paste secrets into chat. Guide them to enter secrets locally.
- Do not upload publicly, schedule public release, delete a post, or change channel settings without the user's explicit confirmation of the exact action, account, asset and metadata.
- Default upload privacy is `unlisted` for pilot/testing. Public release requires explicit approval.
- Avoid copied Reddit stories, unlicensed footage/music, copyrighted characters, scraped social posts and repetitive mass-produced templates. Maintain a rights/source manifest per project.
- Human review is required for factual claims, rights, AI/synthetic-content disclosure, child-safety/ad-suitability, captions, and final render.
- Do not claim monetization approval or guaranteed views/income.
- Do not overwrite an existing user file without inspecting it and creating a backup or explaining the change.

## Development workflow

- Work in small phases from `BUILD_ROADMAP.md`.
- Before installing dependencies, state why they are needed and check whether they already exist.
- Use PowerShell syntax on Windows.
- After each phase, run tests and update `docs/PROJECT_STATE.md`, `docs/DECISIONS.md`, and the relevant README.
- Keep command output, paths and errors factual. Do not say a tool is connected unless its connection has been verified.
- Stop after the current phase and report the exact next user action. Do not start public publishing as part of setup.

## Persistent handoff

`docs/PROJECT_STATE.md` is the cross-account handoff record. Update it at the end of every work session with:
- current phase;
- completed and tested items;
- files changed;
- exact setup state (without secrets);
- known errors/blockers;
- next step and acceptance test.

Treat repo files as the source of truth, not a previous Claude account's memory.
