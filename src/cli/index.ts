#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Command, Option } from 'commander';
import { ConfigError, describeConfig, loadConfig, type AppConfig } from '../core/config.js';
import { createPackage, listPackages, validatePackage, type Stage, type ValidationReport } from '../core/contentPackage.js';
import { checkEnvironment } from '../core/environment.js';
import { createLogger, type Logger } from '../core/logger.js';
import { REPO_ROOT } from '../core/paths.js';
import { DEFAULT_VOICE, listWindowsVoices } from '../audio/windowsTts.js';
import { buildShort } from '../pipeline/buildShort.js';
import type { VideoFormat } from '../core/schemas/common.js';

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
  .description('YouTube Creator Automation — local workflow CLI.\nPhase 2: content packages and local Short rendering. Uploading (Phase 3) is not built yet.')
  .version(pkg.version);

program
  .command('doctor')
  .description('check required tools and show configuration (credentials are masked)')
  .action(() =>
    run('doctor', ({ config }) => {
      console.log('Tools');
      const checks = checkEnvironment();
      for (const c of checks) {
        console.log(`  ${c.found ? 'OK     ' : 'MISSING'} ${c.name.padEnd(8)} ${c.detail}${!c.found && c.fix ? `  -> ${c.fix}` : ''}`);
      }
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
  .description('list the built-in Windows voices available for narration')
  .action(() =>
    run('voices', async () => {
      for (const v of await listWindowsVoices()) console.log(`${v.name.padEnd(28)} ${v.culture.padEnd(7)} ${v.gender}`);
    }),
  );

program
  .command('build-short')
  .description('render a vertical Short from a content package: narration, captions, video, poster, checks (no upload)')
  .argument('<content-id>')
  .option('--preview', 'render a fast 540x960 preview instead of the final 1080x1920', false)
  .option('--voice <name>', 'Windows voice (see: creator voices)', DEFAULT_VOICE)
  .option('--rate <n>', 'speaking rate, -10 (slow) to 10 (fast)', '0')
  .option('--concurrency <n>', 'parallel render tabs; keep 1-2 on 8 GB RAM (D-015)', '1')
  .action((contentId: string, opts: { preview: boolean; voice: string; rate: string; concurrency: string }) =>
    run('build-short', async ({ config, log }) => {
      const rate = Number(opts.rate);
      const concurrency = Number(opts.concurrency);
      if (!Number.isInteger(rate) || rate < -10 || rate > 10) throw new Error('--rate must be a whole number from -10 to 10');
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
      });
      console.log(`
Output:   ${result.output}`);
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

await program.parseAsync(process.argv);
