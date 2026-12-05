# Growth test plan — LEARNwithVIAN

Approved by the owner on 2026-12-03 (D-043 to D-047). Treat this file as the source of truth for what to make next.

## Channel topic (D-043)

**"Learn one useful thing in under 60 seconds"**: global, evergreen, safe for all ages, no face needed.

The owner asked Claude to choose a broad topic and to test before narrowing down. This replaces the "niche undecided" state (D-001).

## Test matrix — round 1

| Series | Idea | Example |
|---|---|---|
| A. How does it work? | Everyday science, explained simply | Why is the sky blue? How does a fridge cool? |
| B. Brain & study tricks | Memory, focus, study methods (evidence-based only) | A 10-second memory trick |
| C. Quick life skills | Practical, safe skills | The 2-minute rule; folding a shirt fast |
| D. Did you know? | Surprising and verified facts (nature, space, history) | One fact with a source |

Languages: **English, Hindi and Telugu** (D-044). Each language version is written for that language, not machine-translated word for word, and is checked before upload.

Round 1 has 3 ideas per series, giving 12 ideas. Make them in each language, so up to 36 Shorts. Upload them over about 2 weeks, mixing series and languages each day.

## Formats to test (added 2026-12-03, D-054)

Each format is applied to the 4 series:

1. **Rapid facts / countdown** ("3 things you didn't know about…")
2. **Myth vs truth** ("Everyone says X. Actually…")
3. **How it works** (question hook, then the answer)
4. **Quote + meaning:** a verified quote, who said it, and how to use it today, with soft Audio Library music. Never a bare quote-on-background template.
5. **Trend explainer:** today's trending topic in 30–50 s, using safe topics only.

A daily long video, "Today's trends explained" (3–6 min, 16:9), arrives in Phase 5.

## Decision rule after each round

Score each video **7 days after upload** on:

1. **Average percentage viewed** — the main signal for Shorts
2. **Views** (separating views from the Shorts feed from views from search and other sources, where the API reports it)
3. Likes and shares per 1,000 views
4. Subscribers gained per 1,000 views

Then compare the results by **series** and by **language**:

- Keep the top 1–2 series and the best 1–2 languages.
- Drop the rest.
- Run round 2 with more of the winners.
- Repeat every ~2 weeks.

Each round's report goes in `docs/reports/`.

## Money (honest expectations)

- YouTube pays only after the YouTube Partner Program accepts the channel. Typical thresholds are 1,000 subscribers plus either 10 million Shorts views in 90 days or 4,000 public watch hours. Check the current rules when applying.
- Revenue data (RPM) appears in the API only after monetisation. Until then, language "money" comparisons rely on public estimates. Those estimates vary widely:
  - Some sources say English earns about 3–5× more per view than Hindi, and more than regional languages.
  - Measured data puts Shorts RPM in India very low (around $0.01 per 1,000 views).
- So: choose languages by **views and watch time first**. Use RPM only as a tie-breaker.
- No views or income are guaranteed.

## Volume and limits (D-045)

- The owner wants **several uploads per day**.
- **Updated 2026-12-05 (D-060):** uploads now have their own bucket of 100 per day, and captions cost 400 of the shared 10,000 units. So the API allows about 20 Shorts per day with captions. The practical limits are review time, render time and quality. Daily target: 4–6 Shorts, plus 1 long video from Phase 5.
- Every video still needs owner review and approval (CLAUDE.md). This can be done in **batches**: one review of several finished Shorts, then one preview per video.
- Avoid "repetitive / mass-produced" content. YouTube's policy removes such channels from monetisation. Every Short gets its own script, visuals and hook.

## Voices (D-046)

| Language | Voice | Licence / terms | Status |
|---|---|---|---|
| English | Windows: Mark, Zira, David (US); Heera, Ravi (Indian English) | Microsoft built-in. Owner accepted the Windows voice terms on 2026-12-03 | Installed |
| Hindi | Windows: Kalpana (female), Hemant (male) | Microsoft built-in (same terms) | **Installed 2026-12-03** |
| Telugu | Piper `te_IN-padmavathi-medium` (female), `te_IN-venkatesh-medium` (male) | **CC BY 4.0** (dataset AI4Bharat IndicVoices-R): commercial use allowed **with attribution in the description** | **Approved (owner delegated) and installed 2026-12-03** via `scripts/setup-piper.ps1`; first Telugu test render passed |
| Not used | Piper `hi_IN-pratham`, `hi_IN-priyamvada` | CC BY-NC-SA 4.0 = **non-commercial** | Rejected |
| Not used | Piper `te_IN-maya`, `hi_IN-rohan` | IIT Madras IndicTTS licence PDF, not reviewed | Not used unless reviewed |

Windows has no Telugu text-to-speech voice. The licences above were checked on 2026-12-03 from each voice's MODEL_CARD on Hugging Face (rhasspy/piper-voices). Re-check them before the first monetised use.

Every video with a synthetic voice keeps `containsSyntheticMedia: true` plus a line in the description.

## Build work (Phase 4 "test & learn")

1. Multi-language narration:
   - Windows OneCore voices through the WinRT API (Hindi, Indian English).
   - Piper for Telugu.
   - Word timings for captions.
2. Fonts for Devanagari and Telugu captions: Noto Sans Devanagari and Noto Sans Telugu, both under OFL.
3. More engaging visuals: a strong hook in the first 2 seconds, moving icons and shapes, and quicker cuts. No stock footage unless its licence is verified.
4. Batch production and batch review flow.
5. Analytics reader using the YouTube Analytics API (read-only scope `yt-analytics.readonly`). It writes a round report and recommends the next round.
6. Idea research using free public sources only. Facts get citations in each package's `research.md`.

## Owner actions

1. ~~Install the Hindi voice on Windows~~ (done 2026-12-03).
2. ~~Approve the Telugu voices~~ (done 2026-12-03).
3. Download 10–15 YouTube Audio Library tracks marked "attribution not required" into `assets/music/youtube-audio-library/` (D-048).
4. Enable the **YouTube Analytics API** in the Google Cloud project, then run `youtube-login` once more when Claude adds the analytics permission.
