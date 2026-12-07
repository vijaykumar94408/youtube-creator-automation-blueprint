# Technologies and tool comparisons

_Generated from knowledge/kb.json by `creator kb-render`. Do not edit by hand; use the kb-* commands._

### KB-0010 Hugging Face ZeroGPU image-to-video (Wan2.2-5B / LTX-Video)

**Status:** evaluating · **Business:** youtube · **unverified** · **Cost:** Free quota about 5 GPU-min/day (re-check) · Tags: ai-video, huggingface, zerogpu

Possible free source of a few short AI clips per day. Not built yet.

Sources: D-066

### KB-0033 HyperFrames (HeyGen) HTML-to-MP4 video framework

**Status:** new · **Business:** platform · **unverified** · **Cost:** 0 (Apache-2.0) · Tags: video, rendering, motion-graphics, remotion-alternative

Open-source framework that renders HTML/CSS/seekable animations to deterministic MP4; built for AI agents. Possible alternative to Remotion. Not evaluated on Windows / 8 GB yet; no reason to switch while Remotion works.

Sources: https://github.com/heygen-com/hyperframes (README checked 2026-12-07); references/reports/video-99571/report.md 0:37

### KB-0001 faster-whisper for local speech to text

**Status:** implemented · **Business:** platform · **Cost:** 0 (MIT); ~0.6 GB models · Tags: whisper, stt, transcription, local

Whisper on CPU in int8 with voice-activity detection. 'small' is good for English (near-exact on our octopus Short); Thai/Indic speech is weak on small. Model auto-picks base when under 1.5 GB RAM is free.

Sources: D-069; references/reports/style-reference-short/report.md

### KB-0002 RapidOCR (ONNX) for on-screen text

**Status:** implemented · **Business:** platform · **Cost:** 0 (Apache-2.0) · Tags: ocr, onnx, local

pip-only OCR with models in the wheel; reads Latin and Chinese only. Hindi/Telugu/Thai text comes out garbled, so reports flag it as unreliable.

Sources: D-069

### KB-0003 pypdf + pypdfium2 for PDF knowledge ingestion

**Status:** implemented · **Business:** platform · **Cost:** 0 (BSD-3 / Apache-2.0) · Tags: pdf, ocr, ingestion

pypdf reads the PDF text layer; pages with almost no text (scans) are rendered by pypdfium2 and read with RapidOCR.

Sources: D-071

### KB-0004 FFmpeg scene-change detection for frame sampling

**Status:** implemented · **Business:** platform · **Cost:** 0 · Tags: ffmpeg, frames, scene-detection

One pass: select='gt(scene,T)' plus a frame at least every N s as a safety net for slow screen recordings; dedupe needs both picture hash and on-screen text to match.

Sources: D-069

### KB-0005 Remotion for React video composition

**Status:** implemented · **Business:** youtube · **Cost:** Free for individuals and small companies; company licence above that (re-check) · Tags: remotion, rendering, react

Shorts, captions, posters and thumbnails are React components rendered headlessly. Uses about 1-2 GB RAM; crashes if FFmpeg encodes at the same time on this 8 GB laptop.

Sources: ARCHITECTURE.md

### KB-0006 Kokoro-82M English text-to-speech

**Status:** implemented · **Business:** youtube · **Cost:** 0 (Apache-2.0) · Tags: tts, voice, english, local

Local natural English voices (af_heart, am_michael). Needs a de-esser on narration (owner heard 'shh').

Sources: D-053; D-067; D-068

### KB-0007 Piper Telugu and Windows OneCore Hindi voices

**Status:** implemented · **Business:** youtube · **Cost:** 0 · Tags: tts, voice, telugu, hindi

Telugu: Piper te_IN-padmavathi (CC BY 4.0, credit in description). Hindi: Windows Kalpana. Kept by owner choice after better voices proved too slow.

Sources: D-050; D-067

### KB-0008 Cloudflare Workers AI FLUX-1-schnell for AI pictures

**Status:** implemented · **Business:** platform · **Cost:** Free daily allowance (about 170 images/day by our estimate); never charges unless upgraded · Tags: ai-image, flux, cloudflare

Free daily neurons (~58 per image). FLUX often draws garbled text on paper, screens, calendars and book spines: prompts must avoid anything with writing, and every picture is checked by eye.

Sources: D-061; D-066; 2026-12-07 picture review (r2 remakes)

### KB-0009 Pixabay API for licensed real photos

**Status:** implemented · **Business:** platform · **Cost:** 0 (Pixabay licence) · Tags: pixabay, photos, stock, rate-limit

Free licence photos. Search results differ from the website (vertical + popular), so final pictures use an exact id chosen by eye. HTTP 429 blocks can last over a minute: retries wait up to ~3.5 min.

Sources: D-061; src/images/sources.ts
