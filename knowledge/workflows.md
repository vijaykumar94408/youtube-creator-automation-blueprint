# Automation workflows

_Generated from knowledge/kb.json by `creator kb-render`. Do not edit by hand; use the kb-* commands._

### KB-0026 Short: package to unlisted upload with owner approval

**Status:** implemented · **Business:** youtube · Tags: pipeline, upload, approval

create package -> validate -> build-short --preview -> picture check by eye -> final render -> owner review recorded -> youtube-preview (approval code) -> owner yes -> youtube-upload (unlisted) -> status check.

Sources: ARCHITECTURE.md; CLAUDE.md

### KB-0027 Knowledge loop: reference to report to knowledge base

**Status:** implemented · **Business:** platform · Tags: knowledge, ingestion, loop

Drop a source in references/ -> refs-analyse/refs-watch -> report.md -> Claude checks, researches alternatives, writes Expert notes -> kb-add entries -> owner approves improvements -> implement, test, document.

Sources: D-069; D-071; .claude/skills/knowledge-loop
