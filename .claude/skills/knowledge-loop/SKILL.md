---
name: knowledge-loop
description: Continuous learning and improvement loop. Turns references the owner adds (videos, reels, screenshots, audio, PDFs, notes, links) into checked knowledge, compares technologies, proposes the smallest useful improvement, implements approved ones, tests and documents them. Use when the owner adds references, says "learn from this", "improve the system", or asks what to build next.
---

# Knowledge and improvement loop (D-071)

Cycle: **receive → analyse → research → compare → design → (approval) → implement → test → evaluate → document**.

## 0. Before starting
- Read `knowledge/README.md` (the open items), `docs/BACKLOG.md`, `docs/PROJECT_STATE.md`, and the last 10 rows of `docs/DECISIONS.md`.
- **Budget for one run:** at most 5 new sources, 3 research questions and 1 implemented improvement, unless the owner sets another budget.

## 1. Receive and analyse
```powershell
npm.cmd run creator -- refs-list
npm.cmd run creator -- refs-analyse            # new/changed files + new lines in references\links.txt
```
For each new `references/reports/<name>/report.md`, follow the `analyse-reference` skill:
- look at the frames, pictures and pages;
- correct the automatic findings;
- write the Expert notes.

Each Expert notes section must cover, with timestamp/page evidence:
- the main idea and its purpose;
- the business opportunity;
- the full workflow;
- the tools, APIs, MCP servers, plugins and agents;
- the prompts and settings shown;
- the inputs and outputs;
- the dependencies;
- pricing and free-tier limits;
- security, copyright and platform restrictions;
- possible improvements.

Mark anything uncertain as **unverified**.

## 2. Research and compare (do not just copy the video)
- For each tool or workflow that matters, use the `tech-researcher` agent. Ask it: is this current? Is there a free/open-source alternative? Does it fit Windows with CPU only and 8 GB RAM? Can existing code do it?
- For each new business idea, use the `opportunity-evaluator` agent.
- Run independent agents in parallel, and give each one a narrow question.
- Skip any research already in `knowledge/technologies.md` or `knowledge/opportunities.md` that is less than 60 days old.

## 3. Record in the knowledge base
```powershell
npm.cmd run creator -- kb-add --file <entries.json>   # refuses near-duplicates
npm.cmd run creator -- kb-set KB-0012 --source "references/reports/x/report.md 1:42" --status evaluating
npm.cmd run creator -- kb-dupes ; npm.cmd run creator -- kb-merge <keep> <drop>
```
- One entry per idea, opportunity, technology, workflow, experiment, test result or cost.
- If a similar entry exists, **add the evidence to it** (`kb-set --source`) instead of making a new one.
- Keep rejected and failed entries; they stop the same mistake from happening again.

## 4. Design the smallest improvement
- Do a gap analysis: what exists (name the files), what is missing, and which existing code can be reused.
- Propose **one** change, with its acceptance test, cost, risk and effort.

**Ask the owner first** (AskUserQuestion, with the exact change) when the change:
- adds a new business module or activates one;
- adds a dependency over about 200 MB, or any paid or account-based service;
- changes publishing, channel settings or the niche;
- deletes or rewrites working features.

Small internal fixes inside an approved scope may go ahead (memory: autonomy-preference).

## 5. Implement, test, evaluate
- Change the least code needed. Keep existing commands and outputs working.
- `npm.cmd run verify` (build + all tests + secret scan) must pass. Add tests for new logic.
- Test on a real input, and record the result: `kb-add --type test`, or `kb-set <id> --status implemented|failed`.

## 6. Document
Update all of these:
- `docs/DECISIONS.md` (new D-number);
- `docs/PROJECT_STATE.md`;
- the relevant README or skill;
- the KB entry status.

Then commit.

## Stop rules (no infinite loops)
Stop and report when any of these is true:
- the budget is used up;
- the acceptance test passes and no open item in scope is cheaper than one hour of work;
- the next step needs the owner (approval, account, money, upload, niche or scope);
- the same research question would be repeated;
- a step failed twice for the same reason (record it as a failed experiment and ask).

## Never
- Publish, list products, sign up, buy, or change channel/account settings without the owner's explicit yes on the exact action.
- Download other creators' videos, or reuse their footage, music, text or characters (D-058).
- Put keys in files other than `.env.local`, or ask for secrets in chat.
- Promise income, views or monetization.
