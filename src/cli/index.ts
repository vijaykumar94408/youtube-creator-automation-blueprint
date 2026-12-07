#!/usr/bin/env node
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { Command, Option } from 'commander';
import { ConfigError, describeConfig, loadConfig, type AppConfig } from '../core/config.js';
import { createPackage, listPackages, validatePackage, type Stage, type ValidationReport } from '../core/contentPackage.js';
import { checkEnvironment } from '../core/environment.js';
import { createLogger, type Logger } from '../core/logger.js';
import { REPO_ROOT } from '../core/paths.js';
import { VOICES } from '../audio/narrator.js';
import { buildShort } from '../pipeline/buildShort.js';
import { buildLoop } from '../pipeline/buildLoop.js';
import { buildTimer } from '../pipeline/buildTimer.js';
import type { VideoFormat } from '../core/schemas/common.js';
import { explainAuthError, getAuthorizedClient, interactiveLogin } from '../youtube/auth.js';
import {
  applyVisibilityChange,
  formatPreview,
  formatVisibilityPreview,
  prepareUpload,
  prepareVisibilityChange,
  privacyLabel,
  setThumbnail,
  uploadApproved,
  uploadCaptions,
  videoStatus,
  type UploadResult,
} from '../youtube/publish.js';
import type { PrivacyStatus } from '../youtube/api.js';
import { openYouTube } from '../youtube/session.js';
import { formatTrendReport, scanTrends } from '../trends/scan.js';
import { applyPlaylists, createPlaylistApi, formatPlaylistPlan, planPlaylists } from '../youtube/playlists.js';
import { deleteTokens, hasTokens, tokenFile } from '../youtube/tokenStore.js';

const pkg = JSON.parse(readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8')) as { version: string };

/** Load config + logger for a command; print friendly errors and set a failing exit code. */
async function run(command: string, action: (ctx: { config: AppConfig; log: Logger }) => Promise<void> | void): Promise<void> {
  let config: AppConfig;
  try {
    config = loadConfig();
  } catch (err) {
    console.error(err instanceof ConfigError ? err.message : `Could not load configuration: ${(err as Error).message}`);
    console.error('Fix the values in .env.local (never paste secrets into chat).');
    process.exitCode = 1;
    return;
  }
  // Commands print their own output; the logger only writes the JSONL file in logs/.
  const log = createLogger({ scope: command, logDir: config.logDir, console: false });
  try {
    log.info('command started', { argv: process.argv.slice(2) });
    await action({ config, log });
    log.info('command finished', { exitCode: process.exitCode ?? 0 });
  } catch (err) {
    log.error('command failed', { error: err });
    console.error(`Error: ${(err as Error).message}`);
    process.exitCode = 1;
  }
}

function printReport(report: ValidationReport): void {
  console.log(`Validating "${report.contentId}" (stage: ${report.stage})`);
  console.log(`Folder: ${report.dir}`);
  for (const e of report.errors) console.log(`  ERROR  ${e.file}: ${e.message}`);
  for (const w of report.warnings) console.log(`  WARN   ${w.file}: ${w.message}`);
  console.log(
    report.ok
      ? `PASS — ${report.warnings.length} warning(s)`
      : `FAIL — ${report.errors.length} error(s), ${report.warnings.length} warning(s)`,
  );
}

const program = new Command();
program
  .name('creator')
  .description(
    'YouTube Creator Automation — local workflow CLI.\nContent packages, local Short rendering, and approval-gated YouTube upload (unlisted/private only).',
  )
  .version(pkg.version);

program
  .command('doctor')
  .description('check required tools and show configuration (credentials are masked)')
  .action(() =>
    run('doctor', async ({ config }) => {
      console.log('Tools');
      const checks = checkEnvironment();
      for (const c of checks) {
        console.log(`  ${c.found ? 'OK     ' : 'MISSING'} ${c.name.padEnd(8)} ${c.detail}${!c.found && c.fix ? `  -> ${c.fix}` : ''}`);
      }
      const { analysisToolsInstalled, SETUP_HINT } = await import('../analysis/worker.js');
      console.log(`  ${analysisToolsInstalled() ? 'OK     ' : 'OPTIONAL'} Video analysis (Whisper + OCR, refs-analyse)${analysisToolsInstalled() ? '' : `  -> ${SETUP_HINT}`}`);
      console.log('\nConfiguration');
      for (const [label, value] of describeConfig(config)) console.log(`  ${label.padEnd(22)} ${value}`);
      if (checks.some((c) => c.required && !c.found)) process.exitCode = 1;
    }),
  );

program
  .command('new')
  .description('create a new content package from templates (never overwrites)')
  .argument('<content-id>', 'folder name, e.g. pilot-short-01')
  .addOption(new Option('-f, --format <format>', 'video format').choices(['short', 'long']).makeOptionMandatory())
  .option('-l, --language <code>', 'language code for metadata and captions', 'en')
  .option('--sample', 'mark as a sample/test package that can never be published', false)
  .action((contentId: string, opts: { format: VideoFormat; language: string; sample: boolean }) =>
    run('new', ({ config, log }) => {
      const dir = createPackage(config.projectsDir, contentId, opts);
      log.info('package created', { contentId, format: opts.format, sample: opts.sample });
      console.log(`Created ${opts.sample ? 'SAMPLE ' : ''}${opts.format} package: ${dir}`);
      console.log(`Next: fill in the TODO items, then run: npm run creator -- validate ${contentId}`);
    }),
  );

program
  .command('validate')
  .description('check a content package (draft = planning files; publish = full pre-upload gate)')
  .argument('<content-id>')
  .addOption(new Option('-s, --stage <stage>', 'which check to run').choices(['draft', 'publish']).default('draft'))
  .option('--json', 'print the report as JSON', false)
  .action((contentId: string, opts: { stage: Stage; json: boolean }) =>
    run('validate', ({ config, log }) => {
      const report = validatePackage(config.projectsDir, contentId, opts.stage);
      log.info('validation finished', { contentId, stage: opts.stage, ok: report.ok, errors: report.errors.length });
      if (opts.json) console.log(JSON.stringify(report, null, 2));
      else printReport(report);
      if (!report.ok) process.exitCode = 1;
    }),
  );

program
  .command('list')
  .description('list content packages')
  .action(() =>
    run('list', ({ config }) => {
      const packages = listPackages(config.projectsDir);
      if (packages.length === 0) {
        console.log(`No packages in ${config.projectsDir}. Create one with: npm run creator -- new <content-id> --format short`);
        return;
      }
      for (const p of packages) {
        console.log(`${p.contentId.padEnd(32)} ${p.format.padEnd(7)} ${p.sample ? 'SAMPLE ' : '       '} ${p.title}`);
      }
    }),
  );

program
  .command('voices')
  .description('list the approved narration voices (English, Hindi, Telugu) with licence notes')
  .action(() =>
    run('voices', async () => {
      for (const v of VOICES) console.log(`${v.id.padEnd(34)} ${v.language.padEnd(6)} ${v.gender.padEnd(7)} ${v.credit ? 'credit required' : ''}`);
    }),
  );

program
  .command('build-loop')
  .description('render a code-made satisfying loop Short (storyboard.loop): simulation, synthesised sounds, captions, checks (no upload)')
  .argument('<content-id>')
  .option('--preview', 'render a fast 540x960 preview', false)
  .option('--concurrency <n>', 'parallel render tabs; keep 1-2 on 8 GB RAM (D-015)', '1')
  .action((contentId: string, opts: { preview: boolean; concurrency: string }) =>
    run('build-loop', async ({ config, log }) => {
      const t0 = Date.now();
      const r = await buildLoop({ projectsDir: config.projectsDir, contentId, preview: opts.preview, concurrency: Number(opts.concurrency), log, onProgress: (m) => console.log(`  ${m}`) });
      console.log(`
Output:   ${r.output}
Bounces:  ${r.bounces}${r.finishMs ? ` (fills the circle at ${(r.finishMs / 1000).toFixed(1)} s)` : ''}
Duration: ${r.durationSec.toFixed(2)} s
Loudness: ${r.loudness.integratedLufs.toFixed(1)} LUFS, true peak ${r.loudness.truePeakDb.toFixed(1)} dBTP
Time:     ${Math.round((Date.now() - t0) / 1000)} s`);
      console.log(r.problems.length ? `Problems:
${r.problems.map((p) => `  - ${p}`).join(String.fromCharCode(10))}` : 'Automated checks: PASS. Human review is still required before any upload.');
      if (r.problems.length) process.exitCode = 1;
    }),
  );

program
  .command('build-timer')
  .description('encode a long study/Pomodoro timer video with FFmpeg (storyboard.timer): countdown, chimes, music, checks (no upload)')
  .argument('<content-id>')
  .option('--preview-sec <n>', 'encode only the first n seconds as render/preview.mp4')
  .action((contentId: string, opts: { previewSec?: string }) =>
    run('build-timer', async ({ config, log }) => {
      const t0 = Date.now();
      const previewSec = opts.previewSec ? Number(opts.previewSec) : undefined;
      if (previewSec !== undefined && !(previewSec > 0)) throw new Error('--preview-sec must be a positive number');
      const r = await buildTimer({ projectsDir: config.projectsDir, contentId, previewSec, log, onProgress: (m) => console.log(`  ${m}`) });
      const NL = String.fromCharCode(10);
      console.log(['', `Output:   ${r.output}`, `Duration: ${r.durationSec.toFixed(1)} s`, `Loudness: ${r.loudness.integratedLufs.toFixed(1)} LUFS, true peak ${r.loudness.truePeakDb.toFixed(1)} dBTP`, `Time:     ${Math.round((Date.now() - t0) / 1000)} s`, 'Chapters (for the description):', ...r.chapters.map((c) => `  ${c}`)].join(NL));
      console.log(r.problems.length ? ['Problems:', ...r.problems.map((p) => `  - ${p}`)].join(NL) : 'Automated checks: PASS. Human review is still required before any upload.');
      if (r.problems.length) process.exitCode = 1;
    }),
  );

program
  .command('build-short')
  .description('render a vertical Short from a content package: narration, captions, video, poster, checks (no upload)')
  .argument('<content-id>')
  .option('--preview', 'render a fast 540x960 preview instead of the final 1080x1920', false)
  .option('--voice <id>', 'voice id from: creator voices (default: by package language)')
  .option('--rate <n>', 'speaking rate, -10 (slow) to 10 (fast); default: storyboard voiceRate, else +4')
  .option('--concurrency <n>', 'parallel render tabs; keep 1-2 on 8 GB RAM (D-015)', '1')
  .action((contentId: string, opts: { preview: boolean; voice?: string; rate?: string; concurrency: string }) =>
    run('build-short', async ({ config, log }) => {
      const rate = opts.rate === undefined ? undefined : Number(opts.rate);
      const concurrency = Number(opts.concurrency);
      if (rate !== undefined && (!Number.isInteger(rate) || rate < -10 || rate > 10)) throw new Error('--rate must be a whole number from -10 to 10');
      if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 4) throw new Error('--concurrency must be 1 to 4');
      const started = Date.now();
      const result = await buildShort({
        projectsDir: config.projectsDir,
        contentId,
        preview: opts.preview,
        voice: opts.voice,
        rate,
        concurrency,
        log,
        onProgress: (m) => console.log(`  ${m}`),
        config,
      });
      console.log(`
Output:   ${result.output}`);
      console.log(`Voice:    ${result.voice}${result.voiceCredit ? `  (description must credit: ${result.voiceCredit})` : ''}`);
      console.log(`Poster:   ${result.poster}`);
      console.log(`Captions: ${result.captions}`);
      console.log(`Duration: ${result.durationSec.toFixed(2)} s   Video: ${result.probe.video?.width}x${result.probe.video?.height} ${result.probe.video?.codec}   Audio: ${result.probe.audio?.codec} ${result.probe.audio?.sampleRate} Hz`);
      console.log(`Loudness: ${result.loudness.integratedLufs.toFixed(1)} LUFS, true peak ${result.loudness.truePeakDb.toFixed(1)} dBTP`);
      console.log(`Time:     ${((Date.now() - started) / 1000).toFixed(0)} s`);
      if (result.problems.length) {
        for (const p of result.problems) console.log(`  PROBLEM  ${p}`);
        process.exitCode = 1;
      } else console.log('Automated checks: PASS. Human review is still required before any upload.');
    }),
  );

function printResult(r: UploadResult): void {
  const s = r.state;
  console.log(`Video:     ${s.url}`);
  console.log(`Channel:   ${s.channelId}`);
  if (r.video) {
    console.log(`Privacy:   ${privacyLabel(r.video.privacyStatus, r.video.publishAt)} (requested ${s.requestedPrivacy})`);
    console.log(`Upload:    ${r.video.uploadStatus}${r.video.processingStatus ? `, processing ${r.video.processingStatus}` : ''}`);
    console.log(`Synthetic-content disclosure: ${r.video.containsSyntheticMedia === undefined ? 'not reported' : r.video.containsSyntheticMedia ? 'yes' : 'no'}`);
  }
  console.log(`Captions:  ${r.captions.length ? r.captions.map((c) => `${c.language}${c.name ? ` "${c.name}"` : ''}${c.kind === 'asr' ? ' [YouTube auto]' : c.kind === 'standard' ? ' [uploaded]' : ''} (${c.status ?? '?'})`).join(', ') : 'none listed'}`);
  for (const w of r.warnings) console.log(`  WARN  ${w}`);
}

program
  .command('youtube-login')
  .description('sign in to YouTube in your browser (tokens are stored encrypted for this Windows user, never in the repo)')
  .option('--no-browser', 'print the sign-in URL instead of opening the browser')
  .action((opts: { browser: boolean }) =>
    run('youtube-login', async ({ config, log }) => {
      console.log('Opening Google sign-in. Choose the account that owns the target channel and allow the requested access.');
      const { scopes } = await interactiveLogin(config, {
        openBrowser: opts.browser,
        onUrl: (url) => {
          if (!opts.browser) console.log(`Open this URL in your browser:\n${url}`);
        },
      });
      log.info('youtube login stored', { scopes });
      console.log(`Signed in. Granted: ${scopes.join(' ')}`);
      console.log(`Login stored encrypted at ${tokenFile()}`);
      const channels = await openYouTube(config).myChannels();
      for (const c of channels) console.log(`Channel: ${c.title} (${c.id})${c.customUrl ? ` ${c.customUrl}` : ''}`);
    }),
  );

program
  .command('youtube-logout')
  .description('delete the stored YouTube login from this computer')
  .action(() =>
    run('youtube-logout', () => {
      console.log(deleteTokens() ? `Deleted ${tokenFile()}` : 'No stored YouTube login.');
      console.log('To revoke access completely, also remove the app at https://myaccount.google.com/permissions');
    }),
  );

program
  .command('youtube-channels')
  .description('show sign-in state and the channel(s) of the signed-in account')
  .action(() =>
    run('youtube-channels', async ({ config }) => {
      if (!hasTokens()) {
        console.log('Not signed in. Run: npm run creator -- youtube-login');
        process.exitCode = 1;
        return;
      }
      for (const c of await openYouTube(config).myChannels()) console.log(`${c.title} (${c.id})${c.customUrl ? ` ${c.customUrl}` : ''}`);
    }),
  );

program
  .command('trend-scan')
  .description('read public trend numbers (YouTube mostPopular + Shorts per series/language) into docs/reports; downloads no videos; about 10 search calls + 20 units')
  .option('--region <code>', 'region code', 'IN')
  .option('--days <n>', 'only videos published in the last n days', '30')
  .action((opts: { region: string; days: string }) =>
    run('trend-scan', async ({ config, log }) => {
      if (!hasTokens()) throw new Error('Not signed in. Run: npm run creator -- youtube-login');
      const scan = await scanTrends(getAuthorizedClient(config), { regionCode: opts.region, days: Number(opts.days) });
      const dir = path.join(REPO_ROOT, 'docs', 'reports');
      mkdirSync(dir, { recursive: true });
      const base = path.join(dir, `trends-${scan.scannedAt.slice(0, 10)}`);
      writeFileSync(`${base}.json`, `${JSON.stringify(scan, null, 2)}
`, 'utf8');
      writeFileSync(`${base}.md`, formatTrendReport(scan), 'utf8');
      log.info('trend scan', { quotaUnits: scan.quotaUnits, queries: scan.byQuery.length });
      console.log(`Trend report: ${base}.md (quota: ${scan.quotaUnits} units + ${scan.searchCalls} search calls)`);
    }),
  );

program
  .command('youtube-playlists')
  .description('compare content/playlists.json with YouTube and show the changes with an approval code; --approve applies exactly that plan')
  .option('--approve <code>', 'apply the plan whose approval code was shown')
  .action((opts: { approve?: string }) =>
    run('youtube-playlists', async ({ config, log }) => {
      if (!hasTokens()) throw new Error('Not signed in. Run: npm run creator -- youtube-login');
      const api = createPlaylistApi(getAuthorizedClient(config));
      try {
        if (!opts.approve) {
          const plan = await planPlaylists(api, config.contentRoot, config.projectsDir);
          console.log(formatPlaylistPlan(plan));
          if (plan.actions.length) console.log(`
To apply exactly this: npm run creator -- youtube-playlists --approve ${plan.approvalCode}`);
          return;
        }
        const done = await applyPlaylists(api, config.contentRoot, config.projectsDir, opts.approve);
        log.info('playlists applied', { approvalCode: opts.approve, changes: done.length });
        for (const d of done) console.log(`  ${d}`);
        console.log('Saved playlist ids in content/playlists.json (commit it).');
      } catch (err) {
        throw explainAuthError(err);
      }
    }),
  );

program
  .command('youtube-preview')
  .description('show exactly what would be uploaded, and the approval code needed to upload it (uploads nothing)')
  .argument('<content-id>')
  .action((contentId: string) =>
    run('youtube-preview', async ({ config, log }) => {
      const preview = await prepareUpload(openYouTube(config), { projectsDir: config.projectsDir, contentId, configuredChannelId: config.youtube.channelId });
      log.info('upload preview', { contentId, channel: preview.channel.id, approvalCode: preview.approvalCode });
      console.log(formatPreview(preview));
      console.log(`\nTo upload exactly this: npm run creator -- youtube-upload ${contentId} --approve ${preview.approvalCode}`);
    }),
  );

program
  .command('youtube-upload')
  .description('upload a package after owner approval (needs the code from youtube-preview; privacy/schedule come from metadata.json)')
  .argument('<content-id>')
  .requiredOption('--approve <code>', 'approval code shown by youtube-preview')
  .action((contentId: string, opts: { approve: string }) =>
    run('youtube-upload', async ({ config, log }) => {
      let last = -1;
      const result = await uploadApproved(openYouTube(config), {
        projectsDir: config.projectsDir,
        contentId,
        configuredChannelId: config.youtube.channelId,
        approvalCode: opts.approve,
        onProgress: (f) => {
          const pct = Math.floor(f * 10) * 10;
          if (pct > last) {
            last = pct;
            console.log(`  uploading ${pct}%`);
          }
        },
      });
      log.info('youtube upload finished', { contentId, videoId: result.state.videoId, warnings: result.warnings });
      printResult(result);
      console.log(`State saved: content/projects/${contentId}/publish/youtube.json (commit it so other sessions know this was uploaded)`);
      if (result.warnings.length) process.exitCode = 2;
    }),
  );

program
  .command('youtube-status')
  .description('check an uploaded package on YouTube (privacy, processing, captions)')
  .argument('<content-id>')
  .action((contentId: string) =>
    run('youtube-status', async ({ config }) => {
      printResult(await videoStatus(openYouTube(config), config.projectsDir, contentId));
    }),
  );

program
  .command('youtube-visibility')
  .description('make an uploaded video public, unlisted or private, or schedule it (preview first; apply with --approve)')
  .argument('<content-id>')
  .addOption(new Option('--privacy <privacy>', 'new visibility').choices(['public', 'unlisted', 'private']))
  .option('--publish-at <time>', 'schedule: time with zone, e.g. 2026-12-05T18:00:00+05:30 (sets privacy to private until then)')
  .option('--approve <code>', 'approval code from the preview; without it nothing changes')
  .action((contentId: string, opts: { privacy?: PrivacyStatus; publishAt?: string; approve?: string }) =>
    run('youtube-visibility', async ({ config, log }) => {
      const privacy: PrivacyStatus | undefined = opts.publishAt ? 'private' : opts.privacy;
      if (!privacy) throw new Error('Give --privacy public|unlisted|private, or --publish-at <time> to schedule.');
      if (opts.publishAt && opts.privacy && opts.privacy !== 'private') throw new Error('--publish-at schedules a private video; do not combine it with --privacy public/unlisted.');
      const api = openYouTube(config);
      const base = { projectsDir: config.projectsDir, contentId, privacy, publishAt: opts.publishAt };
      if (!opts.approve) {
        const preview = await prepareVisibilityChange(api, base);
        log.info('visibility preview', { contentId, target: preview.target, approvalCode: preview.approvalCode });
        console.log(formatVisibilityPreview(preview));
        const flags = opts.publishAt ? `--publish-at ${opts.publishAt}` : `--privacy ${privacy}`;
        console.log(`\nTo apply exactly this: npm run creator -- youtube-visibility ${contentId} ${flags} --approve ${preview.approvalCode}`);
        return;
      }
      const result = await applyVisibilityChange(api, { ...base, approvalCode: opts.approve });
      log.info('visibility changed', { contentId, to: privacy, publishAt: opts.publishAt, warnings: result.warnings });
      printResult(result);
      console.log(`State saved: content/projects/${contentId}/publish/youtube.json (commit it)`);
    }),
  );

program
  .command('youtube-captions')
  .description('retry the SRT caption upload for an already-uploaded package')
  .argument('<content-id>')
  .action((contentId: string) =>
    run('youtube-captions', async ({ config, log }) => {
      const state = await uploadCaptions(openYouTube(config), config.projectsDir, contentId);
      log.info('captions uploaded', { contentId, captions: state.captions });
      console.log(`Captions uploaded for ${state.url}`);
    }),
  );

program
  .command('youtube-thumbnail')
  .description('set the custom thumbnail for an already-uploaded long-form package')
  .argument('<content-id>')
  .action((contentId: string) =>
    run('youtube-thumbnail', async ({ config, log }) => {
      const state = await setThumbnail(openYouTube(config), config.projectsDir, contentId);
      log.info('thumbnail set', { contentId });
      console.log(`Thumbnail set for ${state.url}`);
    }),
  );

// ------------------------------------------------------------------ reference-video analysis (D-069)

interface RefsOptions {
  model: string;
  language?: string;
  scene?: string;
  interval?: string;
}

const refsOptions = (cmd: Command) =>
  cmd
    .addOption(new Option('--model <name>', 'Whisper model (auto = small, or base when RAM is low)').choices(['auto', 'tiny', 'base', 'small', 'medium']).default('auto'))
    .option('--language <code>', 'spoken language, e.g. en, hi, te (default: detect)')
    .option('--scene <0-1>', 'scene-change threshold (default 0.3; lower = more frames)')
    .option('--interval <sec>', 'take a frame at least this often (default: 2 s for Shorts, more for long videos)');

const toAnalyseOptions = (opts: RefsOptions, log: Logger) => ({
  model: opts.model as 'auto' | 'tiny' | 'base' | 'small' | 'medium',
  ...(opts.language ? { language: opts.language } : {}),
  ...(opts.scene ? { sceneThreshold: Number(opts.scene) } : {}),
  ...(opts.interval ? { intervalSec: Number(opts.interval) } : {}),
  log,
  onProgress: (m: string) => console.log(m),
});

refsOptions(
  program
    .command('refs-analyse')
    .description('analyse references/ into references/reports/<name>/report.md: videos (frames, speech, on-screen text), audio, images/screenshots, PDFs, .md/.txt, and links in references/links.txt; default: only new or changed sources')
    .argument('[file]', 'one file (path or file name in references/)')
    .option('--force', 'analyse again even if the report is up to date'),
).action((file: string | undefined, opts: RefsOptions & { force?: boolean }) =>
  run('refs-analyse', async ({ log }) => {
    const { REFERENCES_DIR, referenceState } = await import('../analysis/references.js');
    const { ingestFile, ingestPendingLinks, listReferenceFiles } = await import('../analysis/ingest.js');
    mkdirSync(REFERENCES_DIR, { recursive: true });
    const files = file ? [path.isAbsolute(file) || file.includes('/') || file.includes('\\') ? path.resolve(file) : path.join(REFERENCES_DIR, file)] : listReferenceFiles();
    const todo = files.filter((f) => opts.force || referenceState(f) !== 'done');
    const o = toAnalyseOptions(opts, log);
    for (const f of todo) {
      const { reportFile } = await ingestFile(f, o);
      console.log(`Done: ${path.relative(REPO_ROOT, reportFile)}\n`);
    }
    const links = file ? [] : await ingestPendingLinks(o, opts.force);
    for (const l of links) console.log(`Done: ${path.relative(REPO_ROOT, l.reportFile)}`);
    if (!files.length && !links.length) console.log(`Nothing new in ${path.relative(REPO_ROOT, REFERENCES_DIR)}\\. Add a video, audio, picture, PDF, .md/.txt file, or a URL line in references\\links.txt.`);
    else if (!todo.length && !links.length) console.log(`All ${files.length} reference(s) already have current reports (use --force to redo).`);
  }),
);

refsOptions(
  program
    .command('refs-watch')
    .description('keep watching references/ (files and links.txt) and analyse each new or changed source automatically (Ctrl+C to stop)')
    .option('--poll <sec>', 'how often to look for new sources', '10'),
).action((opts: RefsOptions & { poll: string }) =>
  run('refs-watch', async ({ log }) => {
    const { watchReferences } = await import('../analysis/references.js');
    const { ingestFile, ingestPendingLinks, listReferenceFiles } = await import('../analysis/ingest.js');
    const stop = new AbortController();
    process.once('SIGINT', () => {
      console.log('Stopping after the current step...');
      stop.abort();
    });
    const o = toAnalyseOptions(opts, log);
    await watchReferences({
      ...o,
      pollMs: Number(opts.poll) * 1000,
      signal: stop.signal,
      listFiles: () => listReferenceFiles(),
      analyseFile: (f) => ingestFile(f, o),
      eachPoll: async () => {
        await ingestPendingLinks(o);
      },
    });
  }),
);

program
  .command('refs-list')
  .description('list reference sources (files and links) and whether their report is up to date')
  .action(() =>
    run('refs-list', async () => {
      const { REFERENCES_DIR, referenceState, reportDirFor } = await import('../analysis/references.js');
      const { kindOf, listReferenceFiles, pendingLinks } = await import('../analysis/ingest.js');
      const files = listReferenceFiles();
      const links = pendingLinks();
      if (!files.length && !links.length) console.log(`Nothing in ${path.relative(REPO_ROOT, REFERENCES_DIR)}\\ yet.`);
      for (const f of files) console.log(`  ${referenceState(f).padEnd(8)} ${(kindOf(f) ?? '').padEnd(6)} ${path.basename(f)}  ->  ${path.relative(REPO_ROOT, path.join(reportDirFor(f), 'report.md'))}`);
      for (const l of links) console.log(`  new      link   ${l.url}`);
    }),
  );

// ------------------------------------------------------------------ knowledge base (D-071)

const csv = (s?: string) => (s ? s.split(',').map((x) => x.trim()).filter(Boolean) : undefined);

program
  .command('kb-add')
  .description('add an entry to the knowledge base (knowledge/kb.json); refuses near-duplicates unless --force')
  .option('--type <type>', 'idea | opportunity | technology | workflow | improvement | experiment | test | cost')
  .option('--title <text>')
  .option('--summary <text>')
  .option('--details <text>')
  .option('--business <name>', 'platform | youtube | instagram | news | ebook | stickers | print-on-demand | templates | affiliate | social-marketing | other')
  .option('--status <status>', 'new | evaluating | approved | in-progress | implemented | parked | rejected | failed')
  .option('--tags <a,b>')
  .option('--source <text...>', 'evidence: report path + time/page, URL, D-0xx')
  .option('--cost <text>')
  .option('--verified', 'checked against official docs or a test')
  .option('--file <entries.json>', 'add many entries: a JSON array of entries with the same fields')
  .option('--force', 'add even when a similar entry exists')
  .action((opts: Record<string, string | string[] | boolean | undefined>) =>
    run('kb-add', async () => {
      const { addItem, loadKb, saveKb, writeViews } = await import('../knowledge/kb.js');
      type In = Parameters<typeof addItem>[1];
      const kb = loadKb();
      const inputs: In[] = opts.file
        ? (JSON.parse(readFileSync(String(opts.file), 'utf8')) as In[])
        : [{
            type: opts.type as In['type'], title: String(opts.title ?? ''), summary: String(opts.summary ?? ''),
            ...(opts.details ? { details: String(opts.details) } : {}),
            ...(opts.business ? { business: opts.business as In['business'] } : {}),
            ...(opts.status ? { status: opts.status as In['status'] } : {}),
            ...(opts.tags ? { tags: csv(String(opts.tags)) } : {}),
            ...(opts.source ? { sources: opts.source as string[] } : {}),
            ...(opts.cost ? { cost: String(opts.cost) } : {}),
            ...(opts.verified ? { unverified: false } : {}),
          }];
      let added = 0;
      for (const input of inputs) {
        const r = addItem(kb, input, Boolean(opts.force));
        if (r.added) {
          added++;
          console.log(`Added ${r.added.id} [${r.added.type}] ${r.added.title}`);
        } else {
          console.log(`Not added (similar entries exist): "${input.title}"`);
          for (const d of r.duplicates.slice(0, 3)) console.log(`  ${d.item.id} (${Math.round(d.score * 100)}%) ${d.item.title}`);
          console.log('  Merge the new facts into the existing entry (kb-set --source ...), or add with --force.');
          process.exitCode = 1;
        }
      }
      if (added) {
        saveKb(kb);
        writeViews(kb);
        console.log(`Saved knowledge/kb.json (${kb.items.length} entries) and refreshed knowledge/*.md`);
      }
    }),
  );

program
  .command('kb-list')
  .description('list knowledge-base entries')
  .option('--type <type>')
  .option('--status <status>')
  .option('--business <name>')
  .option('--search <text>', 'text in title, summary, details or tags')
  .option('--all', 'include merged entries')
  .action((opts: { type?: string; status?: string; business?: string; search?: string; all?: boolean }) =>
    run('kb-list', async () => {
      const { loadKb } = await import('../knowledge/kb.js');
      const q = opts.search?.toLowerCase();
      const items = loadKb().items.filter(
        (i) =>
          (opts.all || !i.mergedInto) &&
          (!opts.type || i.type === opts.type) &&
          (!opts.status || i.status === opts.status) &&
          (!opts.business || i.business === opts.business) &&
          (!q || [i.title, i.summary, i.details ?? '', ...i.tags].join(' ').toLowerCase().includes(q)),
      );
      for (const i of items) console.log(`${i.id}  ${i.type.padEnd(11)} ${i.status.padEnd(11)} ${i.business.padEnd(16)} ${i.title}${i.mergedInto ? `  (merged into ${i.mergedInto})` : ''}`);
      console.log(`${items.length} entr${items.length === 1 ? 'y' : 'ies'}`);
    }),
  );

program
  .command('kb-set')
  .description('update an entry: status, summary, cost, verification, extra sources/tags/related')
  .argument('<id>')
  .option('--status <status>')
  .option('--summary <text>')
  .option('--details <text>')
  .option('--cost <text>')
  .option('--business <name>')
  .option('--verified')
  .option('--source <text...>', 'add evidence')
  .option('--tags <a,b>', 'add tags')
  .option('--related <KB-0001,KB-0002>', 'add related entries')
  .action((id: string, opts: Record<string, string | string[] | boolean | undefined>) =>
    run('kb-set', async () => {
      const { loadKb, saveKb, updateItem, writeViews } = await import('../knowledge/kb.js');
      type Patch = Parameters<typeof updateItem>[2];
      const kb = loadKb();
      const item = updateItem(kb, id, {
        ...(opts.status ? { status: opts.status as NonNullable<Patch['status']> } : {}),
        ...(opts.summary ? { summary: String(opts.summary) } : {}),
        ...(opts.details ? { details: String(opts.details) } : {}),
        ...(opts.cost ? { cost: String(opts.cost) } : {}),
        ...(opts.business ? { business: opts.business as NonNullable<Patch['business']> } : {}),
        ...(opts.verified ? { unverified: false } : {}),
        ...(opts.source ? { addSources: opts.source as string[] } : {}),
        ...(opts.tags ? { addTags: csv(String(opts.tags)) } : {}),
        ...(opts.related ? { addRelated: csv(String(opts.related)) } : {}),
      });
      saveKb(kb);
      writeViews(kb);
      console.log(`Updated ${item.id}: ${item.status} — ${item.title}`);
    }),
  );

program
  .command('kb-dupes')
  .description('show pairs of entries that look like duplicates')
  .action(() =>
    run('kb-dupes', async () => {
      const { findDuplicates, loadKb } = await import('../knowledge/kb.js');
      const kb = loadKb();
      const seen = new Set<string>();
      let n = 0;
      for (const i of kb.items.filter((x) => !x.mergedInto)) {
        for (const d of findDuplicates(kb, i)) {
          const key = [i.id, d.item.id].sort().join('|');
          if (seen.has(key)) continue;
          seen.add(key);
          n++;
          console.log(`${Math.round(d.score * 100)}%  ${i.id} ${i.title}\n     ${d.item.id} ${d.item.title}`);
        }
      }
      console.log(n ? `${n} possible duplicate pair(s). Merge with: kb-merge <keep-id> <drop-id>` : 'No duplicates found.');
    }),
  );

program
  .command('kb-merge')
  .description('merge one entry into another (sources, tags and details are combined; nothing is deleted)')
  .argument('<keep-id>')
  .argument('<drop-id>')
  .action((keepId: string, dropId: string) =>
    run('kb-merge', async () => {
      const { loadKb, mergeItems, saveKb, writeViews } = await import('../knowledge/kb.js');
      const kb = loadKb();
      const kept = mergeItems(kb, keepId, dropId);
      saveKb(kb);
      writeViews(kb);
      console.log(`Merged ${dropId} into ${kept.id}: ${kept.title}`);
    }),
  );

program
  .command('kb-render')
  .description('regenerate knowledge/*.md from knowledge/kb.json')
  .action(() =>
    run('kb-render', async () => {
      const { loadKb, writeViews } = await import('../knowledge/kb.js');
      console.log(`Wrote knowledge/${writeViews(loadKb()).join(', knowledge/')}`);
    }),
  );

await program.parseAsync(process.argv);
