# Connector / MCP / automation tool comparison

Checked 2026-12-02. Product limits and pricing may change; verify before connecting.

| Tool | Agent/MCP | YouTube | Instagram Reels | Permanent free path | What it actually handles |
|---|---|---|---|---|---|
| Postiz | Hosted MCP/CLI/API; self-host option | Yes | Yes | Self-hosted source is free under AGPL-3.0; you pay/maintain hosting, storage and platform apps; bring your own AI keys for self-host AI features | Social calendar, drafts, scheduling, publishing, some AI-assisted social media operations. Not a free unlimited text-to-video engine. |
| PostOnce | Hosted MCP + skills | Yes | Yes | No; 7-day hosted trial, then paid | Upload/schedule to official platforms; the skills are free, the hosted publishing service is not permanently free. |
| n8n Community | Workflow builder; MCP nodes/triggers | Via API/integrations | Via Meta API/custom HTTP nodes | Self-hosted Community edition is free for permitted internal use | Orchestrates API calls and scheduled jobs. You must build the whole workflow. Not a video editor or content model. |
| Postbase | Hosted MCP or self-host/local MCP package | Yes | Instagram is listed as coming soon in current repository | Self-hosted project is free; hosted terms may differ | Social scheduling/publishing for supported platforms. Not yet the combined YT+Instagram choice. |
| Playwright MCP | Open-source browser MCP | Can operate YouTube Studio UI | Can operate Instagram UI where permitted | Yes, software is free; Claude usage still consumes account limits | Browser automation, not a robust publishing API or video generator. |
| YouTube Data API v3 | Direct official API, can be wrapped in local MCP | Yes | No | Standard quota is available without a per-upload software fee | Upload, metadata, caption tracks, thumbnails, scheduling/status. |
| Meta Instagram API | Direct official API, can be wrapped in same local MCP | No | Yes | API access has no separate per-post fee, but app/account setup is required | Publish media for professional accounts; needs media URL and permissions. |

## Practical recommendation

For this personal Windows project, start with the local pipeline and one custom `creator-publisher` MCP wrapper around YouTube Data API. Add Meta Instagram publishing as a second adapter inside the same MCP later. This avoids paying for a social scheduler and keeps the main project under version control.

If the owner prefers an existing all-in-one publishing dashboard instead of maintaining their own adapters, evaluate **Postiz self-hosted** as the first alternative. The cloud version is paid; self-hosting is not zero effort and requires platform configuration, storage, updates and backups.

PostOnce is convenient for a hosted MCP but it is a time-limited trial, so it does not meet a permanent-free requirement.

n8n is optional when the owner wants time-based workflows, event triggers or integrations beyond the local CLI. It is not necessary for the first pilot.
