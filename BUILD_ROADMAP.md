# Build roadmap — phase gates

## Phase 0 — inspect and freeze design

- Verify Windows 11, PowerShell, Git, Node.js, npm, FFmpeg and ffprobe.
- Inspect available RAM and disk space.
- Confirm project directory and whether Git is available.
- Do not install anything until the inspection report is shown.
- Keep channel niche unset; use a neutral test subject until the owner chooses.

**Acceptance:** a machine-readiness report and exact dependency list, with no credentials entered.

## Phase 1 — create the local project skeleton

- Create TypeScript workspace and the documented folders.
- Add content manifest/schema, configuration validation, logger and CLI shell.
- Add project skills, bounded subagents, and project-state tracking.
- Add `.env.example`, `.gitignore` and `.mcp.json.example`.

**Acceptance:** clean install/build, CLI help, sample content package passes schema validation, no secrets in Git.

## Phase 2 — make one local pilot Short (no upload yet)

- Create one original 20–30 second neutral pilot story.
- Generate/use a licensed visual asset, narration, sound bed and SRT.
- Create a 1080×1920 Remotion composition.
- Render final MP4 and poster/thumbnail preview.
- Run ffprobe and caption alignment checks.

**Acceptance:** MP4 plays on Windows, audio is clear, subtitles match, 1080×1920 output is verified, rights manifest is complete, user approves the preview.

## Phase 3 — YouTube API upload test

- Create a Google Cloud project and enable YouTube Data API v3.
- Configure OAuth consent and an authorised OAuth client locally.
- Store refresh/access tokens only in ignored local storage.
- Implement `videos.insert`, `captions.insert`, `thumbnails.set` and status verification.
- Upload the pilot as `unlisted` only.

**Acceptance:** correct channel ID, uploaded video ID/URL, title, description, privacy, caption track and thumbnail verified. No public release.

## Phase 4 — long-form profile and scheduling

- Implement 16:9 render profile and long-form story structure.
- Add chapters, full SRT, thumbnail and metadata QA.
- Add schedule support via `status.publishAt`.

**Acceptance:** one unlisted test long-form video verifies all metadata and captions; future release is scheduled only with approval.

## Phase 5 — optional Instagram Reels

- Confirm the Instagram account is Creator or Business/Professional.
- Create/configure a Meta app and permissions, or choose an approved publishing provider.
- Implement container creation, status polling and media publishing using official endpoints.
- Host the rendered video at a secure public URL while Meta fetches it; expire/remove temporary media safely.

**Acceptance:** a test Reel is published only after explicit approval and the returned post ID/URL is verified.

## Phase 6 — analytics and safe automation

- Add YouTube analytics reports and upload/publish history.
- Add reusable content calendar and performance notes.
- Add retries, idempotency, duplicate protection, notifications and backups.
- Consider Postiz or n8n only if a persistent queue or multi-platform calendar is actually needed.

**Acceptance:** repeatable workflow with logs, no duplicate uploads on retry, clear approval gates and documented rollback/recovery.
