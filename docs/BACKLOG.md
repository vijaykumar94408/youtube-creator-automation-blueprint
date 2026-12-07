# Backlog (owner plans not yet started)

Recorded 2026-12-07 from the owner's message. Nothing here is built yet. Each item starts only when the owner says so, one phase at a time (CLAUDE.md). Decision record: D-070.

## B-1. Channel 1 (LEARNwithVIAN): evergreen first

**Owner direction:** focus on evergreen ideas for Shorts and long videos, not trending topics.

- **What counts as evergreen:** facts, how-things-work explainers, study tricks, life skills, device tests, study timers and satisfying loops. These stay useful for years.
- **What changes:**
  - New ideas come from an **evergreen idea bank**, not from `trend-scan`.
  - Trend data is used only to choose *wording and packaging* (titles, hooks), never the topic itself.
- **To build:**
  1. `content/ideas/evergreen.json`: an idea bank per series and language (topic, angle, sources needed, status).
  2. A "pick next idea" step that avoids repeats and mixes series and formats (repetitive-content rule).
  3. Long-form evergreen formats, such as "10 things about…" compilations of our own Shorts with new narration, and more timer/device-test variants.
- **Acceptance test:** the next 10 packages each come from the idea bank, and none of them depends on a trending event.

## B-2. Channel 2: world news (YouTube + Instagram)

**Owner plan:** a second YouTube channel and a second Instagram account for news from around the world (incidents, crimes and other headlines), as Shorts, Reels and full-length videos.

### Rules this channel must follow (risks to settle before building)

- **No copied news media.**
  - Never reuse TV footage, newspaper photos, other channels' clips or article text. That is a copyright problem, and YouTube treats it as reused content that cannot earn money.
  - News sites are used only to *find and check* facts. The script is original, written from **at least 2 credible sources**, and each source is named in the description.
- **Visuals:** our own maps, timelines, text cards and licensed stock photos.
  - **No realistic AI images of real events or real people.** YouTube requires a disclosure for them, and they can mislead viewers. AI may be used only for clearly symbolic graphics.
- **Crime and violence:**
  - Follow YouTube's violent/graphic content rules and ad-suitability rules. Crime topics often get limited ads.
  - No graphic details or gore.
  - Never name or show minors or victims of sexual crimes.
  - Use "accused" or "alleged" until a court decides, to avoid defamation.
  - Respect each country's reporting laws (for example India's rules on naming survivors).
- **Accuracy:**
  - Every item gets the owner's human review of the facts (CLAUDE.md).
  - Keep a corrections process: pin a correction, or take the video down.
  - Speed is less important than accuracy.
- **Speed conflict:** news goes stale in hours, but our flow needs review and approval. A daily review slot (for example a morning batch) is needed.
- **Cost:**
  - News discovery must use free sources first: public RSS feeds of major outlets, and GDELT (free).
  - Any paid news API is proposed only with its price and free-tier limits shown first, and only with the owner's yes.

### To build (when the owner starts B-2)

1. **Multi-channel support** (this is needed for any second channel):
   - Per-channel login profiles. Today the token store holds one login; change it to `profile` → encrypted token file.
   - A `--channel <profile>` option on the `youtube-*` commands and the MCP tools.
   - `targetChannelId` is already checked per package.
   - Approval codes stay per video.
2. **Channel profiles** in `content/channels.json`: name, channel id, languages, series, default privacy, playlists and voice per channel. `content/projects/<id>` gets a `channel` field.
3. **News pipeline:**
   - `news-scan`: RSS/GDELT headlines → candidate list with sources.
   - The owner picks items.
   - Claude writes a script with ≥2 sources and checks it with `research-topic`.
   - Then the news templates (map + timeline + text cards) → Short / Reel / long "weekly roundup".
4. **Instagram for both accounts** (Phase 5): the official Instagram Graph API.
   - Needs professional (business/creator) accounts linked to Facebook Pages and a Meta app.
   - One login per account. Reels publish limits apply.
5. **Policy gate** for news: an extra check in `compliance-gate`/`policy-check` covering the items above (sources ≥2, no minors/victims named, "alleged" wording, no realistic AI of real events, no third-party media).

**Owner decisions needed before B-2:**
- the channel name and language(s);
- which countries/regions;
- which news categories (crime only, or general world news);
- how many videos a day;
- who reviews, and when.

## B-3. Reference videos: done

Built 2026-12-07 (D-069): put videos in `references/`, run `refs-analyse` or `refs-watch`, and Claude adds expert notes. It works for both channels. For news, use reference videos for format and style only, never for their footage or facts.

Extended 2026-12-07 (D-071): `references/` now also takes audio, screenshots, PDFs, notes and links, and the findings go into the knowledge base (`knowledge/`).

## B-4. Other businesses (owner plan, not started)

**Owner plan (architecture diagram, 2026-12-07):** one shared automation engine serving several businesses: e-books, stickers, print-on-demand, templates, affiliate marketing and social-media marketing, besides YouTube and Instagram.

**Rule:** no business is switched on automatically. For each one:
1. The `opportunity-evaluator` agent writes an evaluation (fit with the shared engine, cost and free-tier limits, legal and platform risks, effort, time to a first result) into the KB entry.
2. The owner decides: test, park or reject.
3. A small test is planned first (for example one e-book or one sticker pack). It is never listed for sale, published or paid for without the owner's explicit yes.

**What each one needs** (first notes, all to be checked by research first):

| Business | Reuses from the engine | New parts | Main risks to check |
|---|---|---|---|
| E-books (KB-0021) | research, scripts, AI pictures, PDF tools | layout to EPUB/PDF, cover | marketplace AI-content disclosure rules, low-content/spam rules, copyright of sources |
| Stickers (KB-0022) | AI pictures, image tools | vector outlines, die-cut layout, print-ready export | trademark/character copying, marketplace rules for AI art |
| Print-on-demand | AI pictures | mock-ups, product listings | trademarks, quality of AI art, platform fees |
| Templates (Canva/Notion etc.) | layout, fonts | template export | platform licence terms for selling templates |
| Affiliate | video channel, descriptions | link tracking, disclosures | FTC/ASCI disclosure rules, YouTube spam rules |
| Social-media marketing | the whole video pipeline | client briefs, client accounts | client data and account access, contracts |

**Acceptance test for starting any of them:** a KB entry with status `approved`, an owner decision row in `docs/DECISIONS.md`, and a written one-page test plan.
