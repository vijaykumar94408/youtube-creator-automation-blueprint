# Improvements (implemented and pending)

_Generated from knowledge/kb.json by `creator kb-render`. Do not edit by hand; use the kb-* commands._

### KB-0018 Sped-up real clip support in build-short

**Status:** new · **Business:** youtube · **unverified** · Tags: ffmpeg, timelapse, video-clips

Per-scene speed applied with FFmpeg setpts so licensed clips can play as a time-lapse.

Sources: references/reports/style-reference-short/report.md

### KB-0031 Keyword-matched B-roll: cut to a picture on its spoken word

**Status:** new · **Business:** youtube · **Cost:** 0 · Tags: pacing, b-roll, shots, editing

Claude tags the key noun of each sentence with a picture; the shot planner (D-072) cuts to that picture exactly when the word is spoken, instead of splitting pictures evenly per scene.

Sources: references/reports/video-99571/report.md 0:55 (Expert notes); D-072

### KB-0035 Structured prompt template for AI pictures and clips

**Status:** new · **Business:** youtube · **Cost:** 0 · Tags: prompts, ai-images, consistency

Title, character sheet, scene beats, camera and sound per prompt, so FLUX pictures and free Wan2.2/LTX clips stay consistent across shots of one video.

Sources: references/reports/video-21347/report.md 0:20-0:35

### KB-0037 Detect Whisper hallucination loops in reference reports

**Status:** new · **Business:** platform · **Cost:** 0 · Tags: whisper, quality, analysis

Whisper base hallucinated '$' amounts and 'music music...' on Telugu-English speech. Flag repeated-token loops and low-confidence segments in the report and suggest re-running with --model small --language xx.

Sources: references/reports/video-99571/report.md

### KB-0017 Climax spotlight effect (zoom + vignette) as a Remotion component

**Status:** implemented · **Business:** youtube · **unverified** · Tags: remotion, effect, editing

Triggered by a storyboard flag on the surprise scene; at most 1.5 s.

Sources: references/reports/style-reference-short/report.md 0:20; D-072

### KB-0019 Faster shot pace in Shorts (target a picture change every 2-3 s)

**Status:** implemented · **Business:** youtube · Tags: pacing, shorts, quality

Our octopus Short measured 3.7 s per shot with refs-analyse; round-2 remakes use 2-4 pictures per scene.

Sources: D-066; PROJECT_STATE 2026-12-07; D-072

### KB-0030 Step progress bar component for how-to and list Shorts

**Status:** implemented · **Business:** youtube · **Cost:** 0 (our Remotion code) · Tags: remotion, retention, shorts, motion-graphics

A bar at the top showing the steps (e.g. 1 Setup, 2 Tools, 3 Style, 4 Edit); the current step lights up in the accent colour. Viewers see how much is left, which helps retention. Storyboard field per scene: step index.

Sources: references/reports/video-99571/report.md 0:07 (Expert notes); D-073
