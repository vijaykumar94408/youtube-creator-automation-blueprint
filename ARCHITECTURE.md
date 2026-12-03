# Architecture — final proposal

## 1. System overview

```text
OWNER REQUEST
     |
     v
CLAUDE CODE DIRECTOR
  |       |        |
  |       |        +--> Research / policy / rights checks (web sources saved to project)
  |       +----------> Content brief + script + storyboard + metadata package
  +------------------> Skills + subagents + project state files
                         |
                         v
                 LOCAL CREATOR ENGINE
              Node.js + TypeScript CLI
                 /               \
                v                 v
       ASSET / AUDIO         VIDEO RENDERER
       images / footage      Remotion + FFmpeg
       narration / music    9:16 Short / 16:9 long
                \                 /
                 \               /
                  v             v
                  QUALITY GATE
      media probe + captions + source/rights manifest
      title/description/tags + disclosure + human review
                         |
                         v
             CREATOR-PUBLISHER MCP
                 /             \
                v               v
       YouTube Data API     Instagram API (Phase 4)
       OAuth 2.0            Creator/Business only
       upload + metadata    public media URL + publish
       SRT + thumbnail
       schedule/status
```

Claude is the planner and operator. The local engine performs repeatable work. The publisher MCP is the single tool interface for publication. No single MCP should be treated as the video model, editor, rights checker and publishing host all at once.

## 2. Components and responsibilities

### A. Claude Code director

- Interprets the user's brief.
- Calls project skills such as `/create-short`, `/create-long`, `/render-review`, `/publish-youtube`, `/publish-instagram`.
- Assigns bounded work to subagents (research, script QA, media QA) when useful.
- Reads/writes project state and produces a clear approval preview.
- Does not store secrets or rely on account-specific memory.

### B. Local creator engine (Node.js + TypeScript)

A deterministic CLI with commands similar to:

```text
creator research <topic>
creator draft <content-id>
creator build-short <content-id>
creator build-long <content-id>
creator validate <content-id>
creator package <content-id>
creator publish-youtube <content-id> --privacy unlisted
creator status <content-id>
```

Exact command names may be refined during implementation. The CLI must be idempotent where possible and log each step.

### C. Visual and audio pipeline

- Remotion: React/TypeScript scenes, typography, transitions, lower thirds and subtitle styling.
- FFmpeg: encode, concatenate, mix audio, normalise/limit audio, resize/crop, burn subtitles and generate preview frames.
- ffprobe: verify dimensions, duration, codecs, frame rate and audio streams.
- Assets: original generated artwork, user-owned media, or media with a recorded commercial-use licence.
- Narration: start with user voice or an optional local TTS adapter. Any online voice provider is a separately approved adapter with its own cost/privacy review.
- Music/SFX: original or correctly licensed assets only.

Do not make paid text-to-video generation a hard dependency. It can be plugged in later behind an `IVisualProvider` interface.

### D. Captions and metadata

Every project should create:

- `captions.srt` — timed subtitle track;
- burned-in captions in the final MP4 for Shorts/social viewing;
- `metadata.json` — title, description, tags, category, language, privacy, made-for-kids declaration, synthetic-media declaration, publish time and target account;
- `thumbnail.png` — mainly for long-form; Short thumbnail handling may have platform/UI limitations;
- `qa-report.md` — checks and human sign-off.

The video should remain understandable with captions on screen. Do not rely exclusively on YouTube automatic captions.

### E. Publishing MCP (one agent-facing interface)

Build one local MCP server named `creator-publisher` with typed tools:

- `youtube_list_channels` — show authorised channel identity;
- `youtube_upload_video` — upload a validated file with metadata and privacy;
- `youtube_upload_captions` — upload SRT/VTT caption track for the uploaded video;
- `youtube_set_thumbnail` — upload long-form thumbnail where supported;
- `youtube_schedule_video` — set a future publish time after the video is private and validated;
- `youtube_get_video_status` — verify upload and publication state;
- `instagram_publish_reel` — later phase only, for an authorised professional account and a publicly reachable media URL;
- `instagram_get_publish_status` — later phase only.

Write operations must require explicit user confirmation. The MCP should return platform IDs, URLs, status, error details and timestamps. It must never say "published" until the API confirms success.

## 3. Why official API first, browser second

YouTube Data API v3 supports video upload with title/description/tags/status metadata, captions upload and thumbnail upload. It supports scheduling via the video's `status.publishAt` field. This is more reliable for large media than clicking through YouTube Studio.

Claude in Chrome can inspect pages, click, fill forms and attach local files, but it requires its extension, the same Claude account/organisation as Claude Code, site permissions, an interactive browser session and manual intervention for CAPTCHA/login. The documented Claude in Chrome local-file upload limit is 10 MB per attach. Therefore use it for research, previewing YouTube Studio and UI-only settings; do not make it the main video uploader.

## 4. YouTube Short and long-form output profiles

### Short profile

- 9:16 vertical, target 1080×1920;
- MP4/H.264 + AAC;
- hook in first 1–2 seconds;
- clear spoken narration;
- high-contrast burned-in captions in safe areas;
- short title/description and relevant tags;
- upload with a user-selected privacy state (pilot = unlisted);
- upload separate SRT caption track.

### Long-form profile

- 16:9 horizontal, target 1920×1080 where source/PC capacity allows;
- MP4/H.264 + AAC;
- narrative sections and optional chapters;
- separate SRT caption track;
- custom thumbnail and detailed description;
- upload, verify and optionally schedule using `status.publishAt`.

Shorts and long-form use the same content brief and channel identity but separate render profiles. Do not stretch/crop a vertical Short into a horizontal long video and call it a complete long-form production.

## 5. Publishing workflow

1. Generate script, storyboard, narration, assets and metadata.
2. Run source/license and originality checks.
3. Render a low-resolution preview; user reviews it.
4. Render final MP4 and SRT; run ffprobe and caption-duration checks.
5. Show a publish preview: channel, format, filename, title, description, tags, thumbnail, captions, disclosure fields and intended privacy/time.
6. User explicitly approves the exact package.
7. Upload as `unlisted` for the first pilot using OAuth.
8. Upload SRT; upload thumbnail where supported.
9. Fetch video resource and verify title, description, privacy and caption track.
10. Only after review, user may approve public publishing or scheduling.

For later automation, allow auto-upload as unlisted only. Keep public publication behind a confirmation gate until the owner explicitly opts in.

## 6. Scheduling

- For YouTube, upload the video ahead of time and use `status.publishAt` to schedule release. Keep it private until the scheduled time.
- For Instagram, publishing is a separate integration; the API requires a publicly reachable video URL so Meta can fetch the media.
- A local PC cannot reliably run a continuous queue while shut down. Once a YouTube video has been scheduled successfully, YouTube handles the release time. Creating new videos still requires the local workflow or an always-on runner.

## 7. Optional social scheduler decision

Evaluate Postiz self-hosted only after YouTube MVP works. It is an open-source agentic scheduler with MCP and support for YouTube and Instagram, but self-hosting requires deployment, storage, platform credentials and maintenance. Postiz Cloud is paid; self-hosting avoids its subscription but does not make third-party AI generation or hosting free.

Do not add PostOnce to the zero-cost baseline. It offers a hosted MCP and convenient posting, but its free access is a limited trial; publishing is not permanently free.

## 8. Non-goals for MVP

- No automatic public posting without a user-approved switch.
- No scraping of Instagram, TikTok or Reddit behind logins.
- No copying viral videos or copyrighted characters/music.
- No guarantee of views, subscribers, YPP approval or earnings.
- No multi-channel network, paid SaaS scheduler or paid text-to-video dependency in the first pilot.
