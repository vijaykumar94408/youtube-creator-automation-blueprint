# Knowledge base

Permanent, Git-tracked memory of this project (D-071). Source of truth: `kb.json`. The Markdown files are generated views.

- Add: `npm.cmd run creator -- kb-add --type idea --title "..." --summary "..." [--business youtube] [--tags a,b] [--source "..."]`, or `kb-add --file entries.json` (Claude uses this after analysing a reference).
- Find: `kb-list [--type idea] [--status new] [--business ebook] [--search text]`; duplicates: `kb-dupes`; merge: `kb-merge KB-0001 KB-0007`.
- Change status: `kb-set KB-0001 --status approved`.

| Type | Entries | View |
|---|---|---|
| idea | 4 | [ideas.md](ideas.md) |
| opportunity | 7 | [opportunities.md](opportunities.md) |
| technology | 11 | [technologies.md](technologies.md) |
| workflow | 2 | [workflows.md](workflows.md) |
| improvement | 7 | [improvements.md](improvements.md) |
| experiment | 4 | [experiments.md](experiments.md) |
| test | 1 | [test-results.md](test-results.md) |
| cost | 1 | [costs.md](costs.md) |

## Open items (15)

| ID | Type | Business | Status | Title |
|---|---|---|---|---|
| KB-0015 | idea | youtube | approved | Evergreen idea bank for channel 1 |
| KB-0010 | technology | youtube | evaluating | Hugging Face ZeroGPU image-to-video (Wan2.2-5B / LTX-Video) |
| KB-0016 | idea | youtube | new | Story-over-visual Short type (setup, slow change, surprise, one-line lesson) |
| KB-0018 | improvement | youtube | new | Sped-up real clip support in build-short |
| KB-0021 | opportunity | ebook | new | E-book creation and selling |
| KB-0022 | opportunity | stickers | new | Stickers and digital artwork selling |
| KB-0023 | opportunity | print-on-demand | new | Print-on-demand products |
| KB-0024 | opportunity | templates | new | Digital templates (planners, Notion/Canva/sheet templates) |
| KB-0025 | opportunity | affiliate | new | Affiliate marketing from channel content |
| KB-0031 | improvement | youtube | new | Keyword-matched B-roll: cut to a picture on its spoken word |
| KB-0032 | idea | youtube | new | Talking-head editing of the owner's own recordings |
| KB-0033 | technology | platform | new | HyperFrames (HeyGen) HTML-to-MP4 video framework |
| KB-0034 | idea | youtube | new | One-word caption style as an A/B option |
| KB-0035 | improvement | youtube | new | Structured prompt template for AI pictures and clips |
| KB-0037 | improvement | platform | new | Detect Whisper hallucination loops in reference reports |

Merged entries: 0. Total: 37.
