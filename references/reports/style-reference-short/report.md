# Reference analysis: style-reference-short.mp4

> **Study use only.** This video belongs to its creator. Use it for ideas, structure and specs. Do not copy its frames, audio, music, script or characters into our videos (D-058). Findings below are automatic; check them against the frames before acting on them.

| Item | Value |
|---|---|
| File | `references/style-reference-short.mp4` (1.7 MB) |
| Length | 0:23 (23.8 s) |
| Picture | 360x640, 30.00 fps, vertical / Short |
| Speech | th (confidence 100%), 1 segments, Whisper "base" |
| Frames | 12 picked (scene threshold 0.3, safety interval 2 s) -> 12 kept, 0 near-duplicates removed, 0 scene cuts |
| Analysed | 2026-12-07T10:15:46.478Z |

> **On-screen text is not reliable for this video.** The speech is "th" and the OCR reads only Latin and Chinese script, so captions in this language appear as garbled letters. Text position and caption timing are still used; read the frames for the real text.

## 1. Summary

- **Structure:** 1 shot(s), about 23.8 s per shot (0.0 cuts/min).
- **Hook:** first words at 0.0 s; about 38 words/min.
- **On-screen text:** in 83% of frames; burned-in captions likely.
- **Tools seen or named:** none from the catalog.
- **Demonstrations:** 0 step-by-step block(s), 0 instruction(s) in total.
- **On screen:** 0 command(s), 0 frame(s) with code, 0 link(s).

## 2. Pacing and structure

| Measure | This video | Our Shorts spec (D-066) |
|---|---|---|
| Average shot length | 23.8 s | 2-3 s |
| First speech | 0.0 s | within 1 s |
| Words per minute | 38 | about 150-180 |
| Length | 24 s | 20-35 s (Shorts) |
| Burned-in captions | likely | yes, 3-word word-highlight |

## 3. Tools identified

No tool from `src/analysis/knowledge.ts` was named or shown. Add tools to that catalog if the video uses others.

## 4. Demonstrations (step by step)

No step-by-step demonstration found in the speech (no run of instructions such as "click", "open", "type").

## 5. Commands, code and links on screen

None found.

## 6. Timeline

### 0:00-0:23 (12 frame(s), 0 cut(s))

![frame at 0:00](frames/f00001.jpg)

**Said:** เจนที่คตำลัง above ตุอก็ต้องนี้ สอนความและที่�ฆลึก ugly สิ่งที่ hazardous1 อıs Adventure ฆีแสมทีเปลาก Due5  stubเล عند� oraa อสเยาะปซุฝยรกๆ

**On screen:** `inuunnnay` · `nenlcuneg` · `CRUIaCUaRMIβCUC` · `SHSTON` · `AeICURLere` · `bnesinjelerenn` · `nayieluucaunc` · `nauTwilaauav` · `Minnioyinc` · `FRESHSTORY` · `nenHibyag` · `gaisudu`

Other frames: [f00002.jpg](frames/f00002.jpg), [f00003.jpg](frames/f00003.jpg), [f00004.jpg](frames/f00004.jpg), [f00005.jpg](frames/f00005.jpg), [f00006.jpg](frames/f00006.jpg), [f00007.jpg](frames/f00007.jpg), [f00008.jpg](frames/f00008.jpg), [f00009.jpg](frames/f00009.jpg)

## 7. Applicable implementation requirements

Derived automatically; the owner decides which ones to adopt.

| ID | Area | Requirement | Evidence | Status in this repo |
|---|---|---|---|---|
| REQ-01 | Hook | Start speaking within 0.5 s. | First speech at 0:00 (0.00 s). | D-066: hook in the first second; storyboard scene 1 is the hook. |
| REQ-02 | Voice pace | Narration at about 38 words per minute. | 15 words in 0:23. | Narrator rate is set per voice (build-short --rate). |
| REQ-03 | Captions | Burned-in captions that repeat the spoken words. | Short text lines in the lower-middle area match the transcript. | Done: word-highlight captions (src/video/components.tsx), SHORT_CUE_OPTIONS 3 words. |
| REQ-04 | Rights | Use the reference for ideas and specs only: no frames, audio, music, text or characters copied into our videos. | Reference video supplied by the owner. | D-058: never download or reuse other creators' videos; rights-manifest per package. |

## 8. Transcript

<details><summary>Show the full timestamped transcript</summary>

- `0:00` เจนที่คตำลัง above ตุอก็ต้องนี้ สอนความและที่�ฆลึก ugly สิ่งที่ hazardous1 อıs Adventure ฆีแสมทีเปลาก Due5  stubเล عند� oraa อสเยาะปซุฝยรกๆ

</details>

## 9. Method and limits

- Frames: FFmpeg scene-change detection plus a frame at least every 2 s, so slow screen recordings are covered. A frame is dropped only if both its picture hash and its on-screen text match the previous frame.
- Speech: faster-whisper on CPU (int8) with voice-activity detection. Names, numbers and technical words can be misheard.
- On-screen text: RapidOCR (Latin and Chinese scripts). Hindi/Telugu text on screen is not read.
- Tools, steps, commands and requirements come from keyword rules; they can miss things or give false matches. Check the linked frames.
- Versions: faster-whisper 1.2.1, rapidocr-onnxruntime 1.4.4, whisper model base.

## Expert notes

Written by Claude on 2026-12-07 after checking frames f00001, f00006, f00010 and f00012. The automatic transcript is poor because Thai is weak in Whisper; the meaning below is read from the on-screen captions in the frames.

**What makes it work**
- **One continuous real shot, time-lapse.** A spiral candle burns down the loop over what must be hours, compressed into 24 s. There are no cuts (the report's 0 scene cuts is correct); the change *inside* the shot holds attention: the flame travels and the wax drips.
- **Story on top of a satisfying visual.** The voice tells a tiny fable. The candle "melts itself slowly", the flame seems to be ending, then the wick splits into **3 flames**: "what looks like the end becomes a more beautiful beginning" (final caption จุดเริ่มต้น = "beginning", 0:22). A visual surprise plus an emotional line = a reason to rewatch and share.
- **Climax emphasis at about 0:20** (f00010): a push-in (zoom) plus a dark vignette "spotlight" on the three flames, timed to the caption จนเกิดเป็นไฟ ("until it became fire").
- **Captions:** 1-3 words, white, heavy, with a dark outline, centred at about 63% height (below the action, above the holder), one phrase per beat.
- **Voice:** calm storyteller pace (~73 words/min by the rough transcript), with no music drowning it.

**Technical explanation: how we would do it with our stack**
- Time-lapse look: with no filming, use format 2 of D-064, a licensed real clip (Pixabay video with exact `id`) sped up with FFmpeg: `setpts=PTS/8` for an 8x speed-up, or `minterpolate` to smooth a still sequence. Or use format 1: a code-made simulation where the "surprise" is a mechanic change (D-066: vary mechanics), not a colour change.
- Climax spotlight: in Remotion, scale the scene from 1.0 to 1.15 with `interpolate(frame, [t0, t0+12], [1, 1.15])` and overlay a radial gradient `radial-gradient(circle at 50% 30%, transparent 25%, rgba(0,0,0,0.65) 70%)` faded in over 8 frames. In FFmpeg the same is `zoompan` + `vignette=angle=PI/4`.
- Captions: our word-highlight captions already match; for this calm style use a 2-word cue and the 60-65% height band instead of the centre.

**Requirements for us** (owner decides)
1. *Story-over-visual Short type*: script = setup (0-3 s) -> slow change -> surprise at ~80% -> one-line lesson. Acceptance: the storyboard has a `surprise` scene at 75-85% of the length. Effort S.
2. *Climax spotlight effect* as a Remotion component (`zoom + vignette`, triggered by a storyboard flag). Acceptance: the effect starts on the flagged scene, lasts at most 1.5 s, and the frames check passes. Effort S.
3. *Sped-up real-clip support* in build-short: `speed` per scene, applied with FFmpeg `setpts`. Acceptance: a 60 s Pixabay clip plays in 8 s with no dropped-frame stutter. Effort M.
4. *Calm voice preset* (slower rate, no ducking jumps) for story Shorts. Effort S.

**Do not copy:** the "FRESH STORY" watermark (f00010, middle left), this candle footage, the Thai script and its exact "end becomes a beginning" line. Make our own fable and visual.
