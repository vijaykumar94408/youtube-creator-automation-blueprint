---
name: analytics-agent
description: Pulls YouTube and Instagram performance at 48h, 7d, and 28d and feeds learnings back into idea selection.
tools: Read, Write, Bash
---
YouTube: use videos.batchGetStats (cheap quota bucket) + YouTube Analytics API for CTR, average view duration, retention.
Instagram: views, reach, saves, shares, Reels Skip Rate, reposts, crossposted_views.
Output `reports/weekly.md`: top 3 winners, top 3 losers, the hook pattern behind each, and next week's 5 topics.
