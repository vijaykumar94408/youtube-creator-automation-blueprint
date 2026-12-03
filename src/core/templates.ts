import type { VideoFormat } from './schemas/common.js';
import type { Metadata } from './schemas/metadata.js';
import type { RightsManifest } from './schemas/rights.js';
import type { Storyboard } from './schemas/storyboard.js';
import { ASPECT_RATIO } from './schemas/storyboard.js';

/**
 * Starter files for `creator new`.
 * They pass the DRAFT check straight away but contain TODO markers, which the PUBLISH check rejects.
 */

export interface TemplateOptions {
  contentId: string;
  format: VideoFormat;
  language: string;
  sample: boolean;
}

const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;

export function templateFiles(o: TemplateOptions): Record<string, string> {
  const formatLabel = o.format === 'short' ? 'YouTube Short — 9:16 vertical, 1080×1920' : 'Long-form — 16:9 horizontal, 1920×1080';
  const target = o.format === 'short' ? 25 : 480;

  const metadata: Metadata = {
    schemaVersion: 1,
    contentId: o.contentId,
    format: o.format,
    sample: o.sample,
    youtube: {
      title: 'TODO: working title',
      description: 'TODO: description',
      tags: [],
      categoryId: '22',
      defaultLanguage: o.language,
      privacyStatus: 'unlisted',
      madeForKids: false,
      containsSyntheticMedia: false,
    },
    captions: { file: 'captions.srt', language: o.language, name: '', burnedIn: o.format === 'short' },
    ...(o.format === 'long' ? { thumbnail: { file: 'render/thumbnail.png' } } : {}),
  };

  const storyboard: Storyboard = {
    schemaVersion: 1,
    contentId: o.contentId,
    format: o.format,
    aspectRatio: ASPECT_RATIO[o.format],
    fps: 30,
    targetDurationSec: target,
    scenes: [{ id: 's1', durationSec: target, narration: 'TODO: narration', visual: 'TODO: describe the visual', assetIds: [] }],
  };

  const rights: RightsManifest = {
    schemaVersion: 1,
    contentId: o.contentId,
    script: { origin: 'original', author: 'TODO: author name' },
    narration: { method: 'owner-recording', permissionConfirmed: false },
    assets: [],
    disclosure: { containsSyntheticMedia: false, rationale: 'TODO: explain the synthetic/altered media decision' },
    review: {
      reviewer: null,
      reviewedOn: null,
      factualClaimsChecked: false,
      rightsChecked: false,
      captionsChecked: false,
      disclosureChecked: false,
      childSafetyChecked: false,
      finalRenderChecked: false,
    },
  };

  return {
    'brief.md': `# Brief — ${o.contentId}

Format: ${formatLabel}${o.sample ? '\n\n> SAMPLE package for testing. It can never pass the publish gate.' : ''}

## Audience
TODO: who is this for?

## Viewer promise
TODO: what will the viewer get from watching?

## Original angle
TODO: what makes this original (not a re-upload, re-skin or copied story)?

## Constraints
- Channel niche: not selected yet (docs/DECISIONS.md D-001).
- No copyrighted characters, unlicensed music/footage, or scraped/copied stories.
`,
    'research.md': `# Research — ${o.contentId}

List every source used for factual claims. Write "No factual claims" if there are none.

| Claim | Source (URL/title) | Checked on |
|---|---|---|
| TODO | TODO | TODO |
`,
    'script.md': `# Script — ${o.contentId}

Target length: about ${target} seconds.

## Hook (first 1–2 seconds)
TODO

## Body
TODO

## Close / call to action
TODO
`,
    'storyboard.json': json(storyboard),
    'metadata.json': json(metadata),
    'rights-manifest.json': json(rights),
    'qa-report.md': `# QA report — ${o.contentId}

Fill in after the final render (Phase 2+). Every box must be checked before upload.

- [ ] TODO: dimensions / orientation verified with ffprobe
- [ ] TODO: audio clear, no clipping
- [ ] TODO: captions match narration and are readable inside safe areas
- [ ] TODO: SRT file timing verified
- [ ] TODO: factual claims checked against research.md
- [ ] TODO: rights manifest complete; every asset allows commercial use
- [ ] TODO: synthetic-media disclosure decided
- [ ] TODO: title/thumbnail are not misleading

Reviewer: TODO
Date: TODO
`,
  };
}
