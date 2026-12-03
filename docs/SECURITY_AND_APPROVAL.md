# Security, rights and publishing approvals

## Secrets

- Keep `.env.local` and OAuth token files out of Git.
- Do not paste tokens into Claude chat or project documentation.
- Never print secrets in logs. Mask values and log only whether a credential is configured.
- Use least-privilege OAuth scopes needed for upload/captions and platform publishing.
- The user completes Google/Meta OAuth in a trusted local browser.

## Publishing approvals

Before any upload, show the exact:

- target channel/account;
- filename, size, duration and aspect ratio;
- title and description;
- tags/hashtags;
- caption language and SRT filename;
- thumbnail/cover file;
- privacy state and scheduled publish time;
- AI/synthetic-media disclosure and made-for-kids declarations, where applicable.

The first upload is Unlisted. Public publication or scheduling requires a separate, explicit confirmation.

## Content rights

Each content package must record:

- script source (original, licensed, commissioned or public-domain);
- image/video source and commercial-use licence;
- music and sound-effects source/licence;
- voice/voice-clone permission where applicable;
- AI-generated or materially altered elements;
- required disclosure decision;
- human reviewer and review date.

Never assume a Reddit post is free to reproduce. Never reuse another creator's footage, music, distinctive characters or script without appropriate rights. If the rights status is unclear, do not publish.

## Quality gate

Reject the render if it has:

- wrong dimensions/orientation or corrupt audio/video;
- mismatched/late captions or unreadable text;
- unverified factual claims;
- missing licence/source record;
- misleading title/thumbnail;
- missing required synthetic-media disclosure;
- near-duplicate or repetitive content without meaningful original value.
