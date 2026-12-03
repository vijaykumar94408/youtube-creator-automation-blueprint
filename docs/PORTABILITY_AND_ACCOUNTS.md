# Portability across Claude Code accounts

## What travels with the project

Commit and share these files through a private Git repository or a zip:

- `CLAUDE.md`, `README.md`, `ARCHITECTURE.md`, `BUILD_ROADMAP.md`;
- `docs/` including project state and decisions;
- `.claude/skills/` and `.claude/agents/` as they are created;
- `.mcp.json` project configuration, containing only server names/commands/URLs and safe variable references;
- source code, schemas, templates and test fixtures.

Claude Code reads `CLAUDE.md` as project context. Project skills and subagents can be version-controlled. Project-scoped MCP configuration belongs in `.mcp.json`; each developer still has to install dependencies and authenticate to external services.

## What does NOT travel

Never commit or copy these as part of a shared repository:

- Claude account credentials or session files;
- Chrome browser profile/cookies;
- Google OAuth access or refresh tokens;
- Meta/Instagram access tokens;
- Postiz/PostOnce or other scheduler tokens;
- `.env.local`, private keys, client secrets or local credential files.

Keep `.env.local`, `token.json`, private credentials and local overrides in `.gitignore`. Use `.env.example` to document variable names without values.

## Using a second person's Claude Pro account

The second person can understand and continue the project if they:

1. Receive the same project folder (preferably by cloning the same private Git repository).
2. Have their own Claude Code installation and sign in with their own eligible Anthropic account.
3. Open Claude Code at the repository root so `CLAUDE.md` and skills load.
4. Install the project's dependencies and configure the project MCP server on their machine.
5. Separately authenticate to the same YouTube/Instagram publishing destination if they are authorised to use that channel.
6. Sign the Claude in Chrome extension into the same Claude account/organisation as the currently active Claude Code session if browser control is needed.

The project files preserve the architecture and progress; they do not transfer a paid Claude subscription, account identity, usage quota, browser session or platform permissions. Do not share account passwords. Each person should use their own authorised account and platform OAuth access.
