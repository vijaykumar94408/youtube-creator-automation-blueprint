import { describe, expect, it } from 'vitest';
import { contentIdSchema, packageFileSchema } from './common.js';
import { metadataSchema, youtubeTagsLength } from './metadata.js';
import { rightsManifestSchema } from './rights.js';
import { storyboardSchema } from './storyboard.js';

const baseMetadata = () => ({
  schemaVersion: 1,
  contentId: 'test-01',
  format: 'short',
  youtube: {
    title: 'A title',
    description: 'A description',
    tags: ['one', 'two words'],
    categoryId: '22',
    defaultLanguage: 'en',
    madeForKids: false,
    containsSyntheticMedia: false,
  },
  captions: { language: 'en', burnedIn: true },
});

describe('contentIdSchema / packageFileSchema', () => {
  it('accepts simple ids and rejects unsafe ones', () => {
    expect(contentIdSchema.safeParse('pilot-short-01').success).toBe(true);
    for (const bad of ['Pilot', 'a--b', '-a', 'a b', '../x', '']) expect(contentIdSchema.safeParse(bad).success).toBe(false);
  });
  it('keeps file paths inside the package', () => {
    expect(packageFileSchema.safeParse('render/short.mp4').success).toBe(true);
    for (const bad of ['../secret.txt', 'C:\\x.mp4', '/etc/x']) expect(packageFileSchema.safeParse(bad).success).toBe(false);
  });
});

describe('metadataSchema', () => {
  it('applies safe defaults (unlisted, not a sample, captions.srt)', () => {
    const m = metadataSchema.parse(baseMetadata());
    expect(m.youtube.privacyStatus).toBe('unlisted');
    expect(m.sample).toBe(false);
    expect(m.captions.file).toBe('captions.srt');
  });

  it('rejects titles over 100 characters or with angle brackets', () => {
    const long = baseMetadata();
    long.youtube.title = 'x'.repeat(101);
    expect(metadataSchema.safeParse(long).success).toBe(false);
    const brackets = baseMetadata();
    brackets.youtube.title = 'a <b>';
    expect(metadataSchema.safeParse(brackets).success).toBe(false);
  });

  it('rejects descriptions over 5000 bytes (multi-byte characters count)', () => {
    const m = baseMetadata();
    m.youtube.description = 'é'.repeat(2501); // 5002 bytes in UTF-8
    expect(metadataSchema.safeParse(m).success).toBe(false);
  });

  it('enforces the tag budget', () => {
    expect(youtubeTagsLength(['a', 'b c'])).toBe(1 + 5 + 1);
    const m = baseMetadata();
    m.youtube.tags = Array.from({ length: 60 }, (_, i) => `tag-number-${i}`);
    expect(metadataSchema.safeParse(m).success).toBe(false);
  });

  it('only allows publishAt with private privacy', () => {
    const scheduledUnlisted = { ...baseMetadata(), youtube: { ...baseMetadata().youtube, privacyStatus: 'unlisted', publishAt: '2027-01-01T10:00:00+05:30' } };
    expect(metadataSchema.safeParse(scheduledUnlisted).success).toBe(false);
    const scheduledPrivate = { ...baseMetadata(), youtube: { ...baseMetadata().youtube, privacyStatus: 'private', publishAt: '2027-01-01T10:00:00+05:30' } };
    expect(metadataSchema.safeParse(scheduledPrivate).success).toBe(true);
  });
});

describe('storyboardSchema', () => {
  const base = {
    schemaVersion: 1,
    contentId: 'test-01',
    format: 'short',
    aspectRatio: '9:16',
    targetDurationSec: 20,
    scenes: [{ id: 's1', durationSec: 20, narration: 'Hi', visual: 'Text' }],
  };
  it('accepts a valid short', () => expect(storyboardSchema.safeParse(base).success).toBe(true));
  it('rejects a short with the wrong aspect ratio', () => expect(storyboardSchema.safeParse({ ...base, aspectRatio: '16:9' }).success).toBe(false));
  it('rejects a short longer than 3 minutes', () => expect(storyboardSchema.safeParse({ ...base, targetDurationSec: 181 }).success).toBe(false));
  it('rejects duplicate scene ids', () =>
    expect(storyboardSchema.safeParse({ ...base, scenes: [base.scenes[0], base.scenes[0]] }).success).toBe(false));
});

describe('rightsManifestSchema', () => {
  const asset = {
    id: 'music-1',
    type: 'music',
    description: 'Background track',
    origin: 'licensed',
    creator: 'Someone',
    licence: 'Licence X',
    commercialUseAllowed: true,
    attributionRequired: true,
    attributionText: 'Music by Someone',
    aiGenerated: false,
  };
  const base = {
    schemaVersion: 1,
    contentId: 'test-01',
    script: { origin: 'original', author: 'Owner' },
    narration: { method: 'owner-recording', permissionConfirmed: true },
    assets: [asset],
    disclosure: { containsSyntheticMedia: false, rationale: 'Real voice, no synthetic media' },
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
  it('accepts a valid manifest', () => expect(rightsManifestSchema.safeParse(base).success).toBe(true));
  it('requires attribution text when attribution is required', () =>
    expect(rightsManifestSchema.safeParse({ ...base, assets: [{ ...asset, attributionText: undefined }] }).success).toBe(false));
  it('rejects duplicate asset ids', () => expect(rightsManifestSchema.safeParse({ ...base, assets: [asset, asset] }).success).toBe(false));
  it('requires aiGenerated for ai-generated origin', () =>
    expect(rightsManifestSchema.safeParse({ ...base, assets: [{ ...asset, origin: 'ai-generated' }] }).success).toBe(false));
});
