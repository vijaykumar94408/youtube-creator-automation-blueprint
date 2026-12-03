---
name: create-content-package
description: Create or complete a content package (brief, research, script, storyboard, metadata, rights manifest) for one YouTube Short or long-form video. Use when the owner asks for a new video idea, script or package.
---

# Create a content package

Status: **available (Phase 1)**.

1. Confirm with the owner: content id (e.g. `pilot-short-01`), format (`short` or `long`), language and topic. The channel niche is **not** selected (D-001) — do not pick one.
2. Create the package (never overwrites):
   `npm run creator -- new <content-id> --format short|long [--language en] [--sample]`
3. Fill every TODO in `content/projects/<content-id>/`:
   - `brief.md`, `research.md` (a source for every factual claim, or "No factual claims"), `script.md`;
   - `storyboard.json` scenes (durations should add up to `targetDurationSec`);
   - `metadata.json` (title up to 100 characters, no `<` or `>`; privacy stays `unlisted` unless the owner explicitly approves otherwise);
   - `rights-manifest.json` (every asset with origin, licence and commercial-use flag).
4. Run `npm run creator -- validate <content-id>` until it passes.
5. Show the owner the brief, script and metadata. Human review is required for factual claims, rights and disclosure.

Rules: original content only; no copied Reddit stories, unlicensed music/footage, copyrighted characters or scraped posts.
