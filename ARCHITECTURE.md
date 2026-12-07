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

## 9. Daily content engine (added 2026-12-03, D-051 to D-055)

The owner's goal is to publish **several Shorts and one longer "trending information" video every day**. The engine below does that with free sources, free voices and owner approval of every upload.

```text
           DAILY TREND SCAN (free, official or public sources)
  YouTube Data API videos.list chart=mostPopular (IN, by category; 1 unit/page)
  Google Trends "Trending now" RSS (geo=IN; public feed)
  Public news RSS headlines (topic discovery only — never copied)
                          |
                          v
              TOPIC SELECTOR (Claude + rules)
   safe-topic filter: no tragedies, elections, medical advice, rumours
   fact check: >= 2 reputable sources per claim -> research.md
                          |
        +-----------------+------------------+
        v                 v                  v
   SHORT FORMATS      DAILY LONG VIDEO    LANGUAGE x VOICE
   facts / myth vs    16:9, 3-6 min       en: Kokoro (natural) / Windows
   truth / how it     "Today's top        hi: Windows Kalpana/Hemant
   works / quote +    trends explained"   te: Piper Padmavathi/Venkatesh
   meaning / lists    chapters + thumb    (free + licensed only, D-046/D-053)
        \                 |                  /
         v                v                 v
        RENDER: Remotion visuals + FFmpeg mix (voice + Audio Library music, D-048)
                          |
                          v
        QUALITY GATE + OWNER BATCH REVIEW (once a day)
                          |
                          v
        creator-publisher: upload private + publishAt slots (approval code per video)
                          |
                          v
        ANALYTICS (YouTube Analytics API) -> weekly report -> next round's plan
```

### Daily schedule and quota (D-052)

**Updated 2026-12-05 (D-060).** Uploads now have their own bucket: 100 per day, 1 per call. search.list also has its own bucket of 100 per day. Everything else shares 10,000 units per day.

| Item | Shared units |
|---|---|
| Long video: SRT + thumbnail | 450 |
| Short: SRT (+ optional custom thumbnail, allowed for Shorts since 2026-11-03) | 400 (450) |
| Short without SRT (captions burned in) | 0 |
| Trend scan + status checks | about 20 (searches use their own bucket) |

So the API is no longer the limit. Even 1 long video + 20 Shorts with SRT fits (about 8,450 units). The real limits are now **owner review time**, **render time** (about 3 minutes per Short on this laptop) and **YouTube's repetitive-content policy**.

Release times are spread with `publishAt`, for example 12:00, 17:00, 19:30 and 21:00 IST. Videos are uploaded once in the morning after the owner approves the batch.

### Content rules for trend-based videos (D-054)

- **Use** trends as *topics*. **Never** reuse other creators' footage, clips, songs, thumbnails or scripts. Visuals are our own: kinetic text, generated shapes and charts, licensed icons.
- **Facts:**
  - Every factual claim has 2 reputable sources, saved in `research.md` and listed in the description.
  - Avoid breaking tragedies, crimes, elections and politics, medical, legal and financial advice, and rumours. These are the riskiest areas for misinformation policy and ad suitability.
  - Never invent quotes or statistics.
- **Quote Shorts** are allowed only with added value:
  - the quote,
  - who said it and its context,
  - how to apply it (a 10–20 second explanation).
  - Quotes must be verified, because misattribution is common.
  - Prefer public-domain authors (India: author dead for more than 60 years) or the owner's own lines.
  - A bare "quote over background + music" template is exactly the "generic / repetitive content" YouTube demonetises, so it is not allowed.
- **No repetitive templates:** each video has its own script, hook and visual variation. Series formats are fine when every episode is distinct.

### Voices (D-053)

The popular "viral narrator" voices (ElevenLabs, TikTok voices) are paid or not licensed for reuse, so they are not used. Celebrity or voice cloning is never used.

Free options:

| Language | Voice |
|---|---|
| English | **Kokoro-82M** (Apache-2.0; 28 natural US/UK voices, for example `af_heart`, `am_michael`) — run as an isolated tool, see D-053. Windows Mark/Ravi as fallback. |
| Hindi | Windows Kalpana/Hemant |
| Telugu | Piper Padmavathi/Venkatesh (CC BY 4.0, credit required) |

Which voice works best is measured, not guessed: voice is a test variable in the analytics report.

## 10. Reference-video analysis (added 2026-12-07, D-069)

Put a video in `references/` and run `creator refs-analyse`, or keep `creator refs-watch` running. Each step runs on its own so that only one heavy process uses RAM at a time (8 GB laptop, CPU only):

1. **ffprobe** reads the facts about the file.
2. **FFmpeg** makes one pass, `select` with `scene`. It picks a frame at every scene change, plus a frame at least every 2-20 s as a safety net for slow screen recordings. Frames are scaled to a 1280 px longest side.
3. **RapidOCR** (ONNX, CPU) reads the on-screen text and the picture hash of every frame. A frame is dropped only when its hash and its text both match the previous kept frame, so a typed command or a menu change is never lost.
4. **faster-whisper** (int8, CPU, with voice-activity detection) makes a timestamped transcript. It uses `small` when 1.5 GB RAM is free, otherwise `base`.
5. **src/analysis/analyse.ts** (pure, unit-tested) finds:
   - tools (catalog in `src/analysis/knowledge.ts`);
   - commands, code and links;
   - spoken steps, grouped into demonstrations;
   - timeline sections and pacing;
   - burned-in captions and watermarks;
   - requirements mapped to this repo.
6. **src/analysis/report.ts** writes `report.md`. The `analyse-reference` skill then has Claude check the frames and write the in-depth "Expert notes". Re-running keeps them.

Python runs in its own git-ignored venv, `tools/video-analysis`, created by `scripts/setup-video-analysis.ps1`. The worker is `scripts/video_analysis_worker.py`. Reference videos are for learning only (D-058). The module never downloads videos.

## 11. Knowledge engine and multi-business design (added 2026-12-07, D-071)

The owner's architecture diagram, mapped to this repo:

```
                 Central AI Director  <------------------------------+
   (Claude Code + CLAUDE.md + .claude/skills + .claude/agents)      |
          |                         ^                               |
          v                         |                               |
   Shared automation engine     Knowledge & research engine         |
   src/core, src/media,         src/analysis (ingest of videos,     |
   src/video, src/audio,        audio, images, PDFs, notes, links)  |
   src/images, src/analysis,    + tech-researcher and               |
   src/mcp-server               opportunity-evaluator agents        |
          |                         |                               |
          v                         v                               |
   Business modules             Persistent knowledge base ----------+
   YouTube (active)             knowledge/kb.json (+ generated .md)
   Instagram (Phase 5)
   e-books, stickers, POD,
   templates, affiliate,
   social marketing (backlog B-4,
   each needs owner approval)
```

**Director.** There is no separate "director" program. The director is Claude Code reading the repo instructions (`CLAUDE.md`), the skills and the agents. That keeps the system independent of one Claude account (D-002): any account that opens the repo gets the same rules and the same memory, because the memory is in files.

**Knowledge and research engine.**
- `src/analysis/ingest.ts` routes each source in `references/` by kind:
  - video → the D-069 pipeline (§10);
  - audio (mp3/wav/m4a/ogg/flac) → faster-whisper transcript;
  - image/screenshot → RapidOCR text in reading order;
  - PDF → pypdf text, and pages without a text layer are rendered with pypdfium2 and OCR'd (max 60 pages);
  - `.md`/`.txt` → read as is;
  - links in `references/links.txt` → a web page is fetched once and stripped to text; YouTube links read only title and channel through the official oEmbed endpoint; Instagram links are not read (log in wall, terms), so the owner saves a screen recording instead.
- For every kind it finds tools, commands, links, steps, and lines about prices/free tiers, integrations (API, MCP, plugin, webhook, agent), prompts/settings and risks (copyright, licence, policy, ban). Each finding carries its location (timestamp, page or line) and goes into `references/reports/<slug>/report.md`.
- These are keyword rules. Claude then reads the report (skill `knowledge-loop`), checks the claims, and writes the Expert notes.
- `tech-researcher` looks for newer or free alternatives and checks prices against official pages, with dates.
- `opportunity-evaluator` scores a business idea (fit, cost, legal/platform risk, effort, time to first result) and recommends park / test / reject.
- Both agents are read-only: they never install, buy, sign up, list or publish.

**Persistent knowledge base.** `knowledge/kb.json` is one validated file (zod schema in `src/knowledge/kb.ts`).
- Entry types: idea, opportunity, technology, workflow, improvement, experiment, test, cost.
- Each entry has a status, a business area, tags, sources, related ids, a cost note and an "unverified" flag.
- `kb-add` refuses near-duplicates (title and tag similarity) and points at the existing entry. `kb-merge` combines two entries without losing sources.
- The Markdown files in `knowledge/` are generated views for reading on GitHub. Decisions stay in `docs/DECISIONS.md` and pending owner plans stay in `docs/BACKLOG.md`. The KB links to them instead of copying them.

**Business modules.** Each business gets its own folder when the owner approves it:
- code in `src/<business>/` and content in `content/<business>/`;
- the shared engine for media, images, voice, analysis and checks;
- its own skill in `.claude/skills/`;
- its own quality and policy gate.

YouTube is the only active module. Nothing is listed for sale, published or paid for without the owner's explicit yes (CLAUDE.md).

**Continuous loop** (skill `knowledge-loop`): receive → analyse → research → compare → design → implement → test → evaluate → document.

Limits per run:
- at most 5 new sources;
- at most 3 research questions;
- at most 1 improvement implemented, and only one that needs no approval: no money, no new account, no publishing and no big scope change.

The loop stops when nothing new arrives or the next step needs the owner. It never runs on its own schedule: the owner starts it.
