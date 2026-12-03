---
name: handoff
description: Start or end a work session on this project. Use at the beginning of every session (including a new Claude account) to load state, and at the end to update docs/PROJECT_STATE.md for the next person.
---

# Handoff (cross-account continuity)

Repo files are the source of truth. Never rely on a previous account's memory.

## Start of session
1. Read `CLAUDE.md`, `README.md`, `ARCHITECTURE.md`, `BUILD_ROADMAP.md`, `docs/DECISIONS.md`, `docs/PORTABILITY_AND_ACCOUNTS.md`, `docs/SECURITY_AND_APPROVAL.md`, `docs/PROJECT_STATE.md`.
2. Run `git status` and `git log --oneline -10`.
3. Run `npm install` (if `node_modules` is missing), then `npm run build` and `npm run creator -- doctor`.
4. Summarise: current phase, completed work, blockers, and the single next action.

## End of session
Update `docs/PROJECT_STATE.md` with: current phase; completed and tested items (with the test result); files changed; exact setup state (no secret values); known errors/blockers; next step and its acceptance test. Add any new decision to `docs/DECISIONS.md`. Run `npm run verify` before committing.

Never write tokens, client secrets, passwords or browser-session details into any file except the git-ignored `.env.local`.
