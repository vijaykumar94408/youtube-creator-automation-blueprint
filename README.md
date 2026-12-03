# YouTube Creator Automation — Portable Blueprint

**Status:** Architecture blueprint only. This is not yet a working uploader or video generator.

This project is designed so different Claude Code accounts can understand and continue the same automation by opening the same project folder (or cloning the same private Git repository).

## Goal

Build a local, niche-agnostic creator workflow that can:

1. Research and plan original content.
2. Create a script, storyboard, narration, subtitles, description, tags and thumbnail brief.
3. Produce a vertical YouTube Short and a horizontal long-form video from reusable templates.
4. Validate media, captions, metadata, licensing and policy disclosures.
5. Upload directly to YouTube through the official YouTube Data API.
6. Add a separate SRT caption track and a thumbnail where supported.
7. Schedule or publish only after the user approves the exact video and metadata.
8. Add Instagram Reels publishing later through the official Instagram API or a publishing adapter.

## Final architecture decision

- **Claude Code:** the director/orchestrator; project instructions and workflows live in this repository.
- **Node.js + TypeScript:** deterministic local workflow CLI and publishing MCP server.
- **Remotion:** create/composite animated video scenes using React.
- **FFmpeg + ffprobe:** render/encode, mux audio, resize, validate duration and create final media files.
- **Narration:** initially support a local TTS adapter or user-provided voice recording. Do not hard-code a paid AI voice provider.
- **Captions:** generate timed `.srt` files and burn readable subtitles into the video. Also upload a separate caption track to YouTube when authorised.
- **YouTube publishing:** official YouTube Data API v3 OAuth. Avoid browser clicks as the main upload mechanism.
- **Instagram later:** Meta Instagram publishing API, which needs a Creator/Business professional account and authorised app/token setup; it is not for personal accounts.
- **Optional scheduler:** self-hosted Postiz or n8n can be evaluated later. Do not make the first MVP depend on a paid scheduler.

## First milestone

Create ONE original 20–30 second vertical pilot Short with:

- 1080×1920 MP4, H.264 video and AAC audio;
- voiceover and sound bed;
- burned-in captions;
- a matching `.srt` file;
- title, description, hashtags/tags and a thumbnail/cover asset where applicable;
- a QA report and rights/source manifest.

Review it locally first. Then upload it as **Unlisted** through the YouTube API and verify the title, description and caption track. Do not publish publicly until the user explicitly approves.

## Start here

1. Read `CLAUDE.md`.
2. Read `ARCHITECTURE.md` and `BUILD_ROADMAP.md`.
3. Read `docs/PORTABILITY_AND_ACCOUNTS.md` and `docs/SECURITY_AND_APPROVAL.md`.
4. Follow `MASTER_PROMPT.md` in Claude Code.
5. Work one phase at a time. Do not implement all phases in one uncontrolled pass.

## Important

A Claude Pro subscription pays for Claude Code usage, not for every external service. YouTube API software use has a quota, not a guarantee of unlimited use. Paid video-generation APIs, hosting, storage and some publishing schedulers can still cost money. See `docs/RESEARCH_AND_LIMITATIONS.md`.
