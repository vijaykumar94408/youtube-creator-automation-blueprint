// Kokoro-82M narration runner (D-053). Copied into tools/kokoro by scripts/setup-kokoro.ps1 and run there,
// as a separate process with its own node_modules, so the main project never imports kokoro-js.
// Input: a UTF-8 JSON request { voice, speed, items: [{ id, text }] } and an output folder.
// Output: <outDir>/<id>.wav per item, plus a JSON summary on stdout. Text in, audio out; nothing else.
import { readFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { KokoroTTS } from 'kokoro-js';

const [requestFile, outDir] = process.argv.slice(2);
if (!requestFile || !outDir) {
  console.error('usage: node kokoro-runner.mjs <request.json> <outDir>');
  process.exit(2);
}
const req = JSON.parse(readFileSync(requestFile, 'utf8').replace(/^﻿/, ''));
mkdirSync(outDir, { recursive: true });

const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'cpu' });
if (!tts.voices[req.voice]) {
  console.error(`Unknown Kokoro voice "${req.voice}". Available: ${Object.keys(tts.voices).join(', ')}`);
  process.exit(3);
}
const results = [];
for (const item of req.items) {
  const audio = await tts.generate(item.text, { voice: req.voice, speed: req.speed ?? 1 });
  const wav = path.join(outDir, `${item.id}.wav`);
  await audio.save(wav);
  results.push({ id: item.id, wav });
}
process.stdout.write(JSON.stringify(results));
