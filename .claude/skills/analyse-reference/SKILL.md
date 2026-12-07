---
name: analyse-reference
description: Analyse a reference video the owner put in references/ (frames, Whisper transcript, on-screen text, tools, demonstrations) and write in-depth expert notes and implementation requirements into its report. Use when the owner adds a video to learn from, asks "analyse this video/reference", or wants to copy a style or technique.
---

# Analyse a reference video (D-069)

Status: **available**. Local and free: FFmpeg scene detection, faster-whisper (CPU), RapidOCR. Nothing is uploaded.

## 1. Run the automatic analysis

```powershell
npm.cmd run creator -- refs-list                    # which videos are new / changed / done
npm.cmd run creator -- refs-analyse                 # every new or changed video
npm.cmd run creator -- refs-analyse <file.mp4> --force --language en   # one video again
npm.cmd run creator -- refs-watch                   # keep watching references\ (Ctrl+C stops)
```

If the tools are missing (`creator doctor` shows OPTIONAL), run `scripts\setup-video-analysis.ps1` once (about 1.1 GB, no account).

Options: `--model base|small` (auto picks small when 1.5 GB RAM is free), `--scene 0.2` for more frames on soft cuts, `--interval 1` for fast screen recordings.

Output: `references/reports/<name>/report.md`, `transcript.srt`, `transcript.json` (committed), and `frames/`, `analysis.json` (local only).

## 2. Check and deepen it (Claude)

1. Read `report.md`. Then look at the frames it links (Read tool on `frames/fNNNNN.jpg`): at least the first frame, every frame named in a demonstration, and one per timeline section.
2. Fix what the automatic pass got wrong. Common errors: a misheard tool name, a garbled OCR line, or a false "step". If the report says the on-screen text is not reliable (non-Latin script), read the captions from the frames yourself.
3. Write the `## Expert notes` section at the end of `report.md`. Replace the placeholder; re-running the analysis keeps this section. Use simple Indian English:
   - **What makes it work:** the hook, the structure, the visual style, the editing techniques, and the sound (music, SFX, voice), each with timestamps.
   - **Technical explanation:** how each technique or tool step is done, and how we would do it with our stack (Remotion component, FFmpeg filter, storyboard field). Give concrete examples, such as a filter string or a storyboard snippet.
   - **Demonstrations:** for each worked example, give the exact steps, the inputs, the settings and the expected result.
   - **Requirements for us:** a numbered list. For each item give the acceptance test and the effort (S/M/L). Keep the ones that fit D-043 and our quality bar (D-066). Mark anything needing a paid tool, an account or the owner's decision.
   - **Do not copy:** list the watermarks, characters, music and exact script lines that must not be reused.
4. Facts in the video (claims, numbers) are unverified until checked with `research-topic`.
5. Record what was learned in the knowledge base (`knowledge-loop` skill, step 3). Use one `kb-add --file entries.json` per reference, with the report path and timestamps as `sources`. Merge with existing entries instead of duplicating them.

Other source kinds use the same report and Expert notes:
- audio (transcript);
- screenshots and images (OCR; look at the picture yourself);
- PDFs (text, with OCR for scanned pages);
- .md/.txt files;
- links in `references/links.txt`. For YouTube links only the public title and channel are read; nothing is downloaded (D-058). Instagram links need a login and are not read.

## Rules

- Reference videos are for learning only (D-058). Never download a video for the owner; they add files themselves. Never reuse frames, audio, music, text or characters in our renders, and never put reference frames into a content package.
- Do not adopt a requirement that changes the niche or the publishing flow without the owner's decision.
- Never suggest a paid service without stating its cost and free-tier limits.
