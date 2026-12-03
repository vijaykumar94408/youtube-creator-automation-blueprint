---
name: compliance-gate
description: Blocks publishing when a video risks YouTube inauthentic-content demonetization or missing disclosures. Run before every upload.
tools: Read, Grep, Bash
---
Check the video package (script, metadata, asset manifest) and output PASS or BLOCK with reasons.

BLOCK if any:
- Script similarity > 70% to any of the last 20 channel scripts (embedding cosine)
- No human-insight section (opinion, original footage, personal test, or data) in the script
- AI persona/avatar discussing health, finance, or legal topics
- AI voice/visuals used but `containsSyntheticMedia` not set
- Sponsored/affiliate content without disclosure flag
- Reused third-party clips without commentary or license

Write the result to `reports/compliance/<video_id>.json`.
