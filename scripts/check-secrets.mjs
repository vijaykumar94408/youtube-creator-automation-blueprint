// Scans every file Git would commit (tracked + untracked-but-not-ignored) for credentials.
// Usage: npm run check:secrets   (exit code 1 if anything is found)
// Prints only file names and the kind of finding — never the matched value.
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const SELF = 'scripts/check-secrets.mjs';

const FORBIDDEN_NAMES = [
  /(^|\/)\.env(\.[^/]+)?$/, // .env, .env.local ... (examples allowed below)
  /(^|\/)token(s)?\.json$/i,
  /(^|\/)credentials\.json$/i,
  /(^|\/)client_secret[^/]*\.json$/i,
  /\.(pem|key|p12|pfx)$/i,
];
const ALLOWED_NAMES = [/(^|\/)\.env(\.[^/]+)?\.example$/];

const PATTERNS = [
  ['Google OAuth client secret', /GOCSPX-[A-Za-z0-9_-]{10,}/],
  ['Google access token', /ya29\.[A-Za-z0-9_-]{20,}/],
  ['Google refresh token', /\b1\/\/0[A-Za-z0-9_-]{20,}/],
  ['Google API key', /AIza[0-9A-Za-z_-]{35}/],
  ['Meta access token', /\bEAA[A-Za-z0-9]{50,}/],
  ['GitHub token', /\bgh[pousr]_[A-Za-z0-9]{30,}/],
  ['Private key block', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  // Same-line only ([ \t], not \s) so an empty `NAME=` followed by another line is not a false positive.
  ['Filled-in secret variable', /^[ \t]*[A-Z0-9_]*(SECRET|TOKEN|PASSWORD)[A-Z0-9_]*[ \t]*=[ \t]*[^\s#]+/m],
];

const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { encoding: 'utf8' })
  .split('\0')
  .filter(Boolean)
  .map((f) => f.split(path.sep).join('/'));

const findings = [];
for (const file of files) {
  if (file === SELF) continue;
  if (FORBIDDEN_NAMES.some((re) => re.test(file)) && !ALLOWED_NAMES.some((re) => re.test(file))) {
    findings.push(`${file}: file of this type must never be committed`);
    continue;
  }
  let size;
  try {
    size = statSync(file).size;
  } catch {
    continue; // deleted in working tree
  }
  if (size > 2_000_000) continue;
  const text = readFileSync(file, 'utf8').replace(/^﻿/, ''); // Windows tools may add a BOM
  if (text.includes('\u0000')) continue; // binary
  for (const [kind, re] of PATTERNS) {
    if (re.test(text)) findings.push(`${file}: possible ${kind}`);
  }
}

if (findings.length) {
  console.error(`Secret check FAILED (${findings.length} finding(s)):`);
  for (const f of findings) console.error(`  - ${f}`);
  console.error('Move secrets to .env.local (git-ignored) and remove them from these files.');
  process.exit(1);
}
console.log(`Secret check passed: ${files.length} file(s) scanned, no credentials found.`);
