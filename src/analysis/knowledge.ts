/**
 * Small catalog of tools that often appear in creator / AI / developer videos (D-069).
 * Used to recognise tools in the transcript and the on-screen text, and to explain each one in the report:
 * what it is, its cost model (as generally known; always re-check the vendor page before relying on it),
 * and what this project already uses for the same job.
 *
 * Add a tool: append an entry. `aliases` are matched as whole words, case-insensitive, unless
 * `caseSensitive` is set (use it for common English words such as "Make" or "Runway").
 */

export type ToolCategory =
  | 'video editing'
  | 'motion graphics'
  | 'AI video'
  | 'AI image'
  | 'AI voice'
  | 'AI assistant'
  | 'speech to text'
  | 'design'
  | 'automation'
  | 'screen recording'
  | 'developer'
  | 'publishing'
  | 'audio';

export interface ToolInfo {
  id: string;
  name: string;
  aliases: string[];
  caseSensitive?: boolean;
  category: ToolCategory;
  /** One or two sentences: what it does technically. */
  what: string;
  /** Cost model as generally known. Not verified per video; check before use. */
  cost: string;
  /** What this repository uses for the same job, or how it could be added. */
  ourEquivalent: string;
}

export const TOOLS: ToolInfo[] = [
  // Video editing and motion
  { id: 'capcut', name: 'CapCut', aliases: ['capcut'], category: 'video editing', what: 'Timeline video editor (desktop/mobile) with templates, auto-captions, effects and keyframes.', cost: 'Free tier; many effects and exports need Pro (paid).', ourEquivalent: 'Remotion compositions (src/video) + FFmpeg mixing (src/audio/mix.ts); captions from src/captions.' },
  { id: 'premiere', name: 'Adobe Premiere Pro', aliases: ['premiere pro', 'adobe premiere'], category: 'video editing', what: 'Professional non-linear editor: multi-track timeline, effects, colour, audio mixing, export presets.', cost: 'Paid subscription.', ourEquivalent: 'Remotion + FFmpeg (scripted, no manual timeline).' },
  { id: 'davinci', name: 'DaVinci Resolve', aliases: ['davinci resolve', 'davinci'], category: 'video editing', what: 'Editor with node-based colour grading, Fusion compositing and Fairlight audio.', cost: 'Free version; Studio is paid.', ourEquivalent: 'Remotion + FFmpeg filters (eq, colour, LUT via lut3d).' },
  { id: 'aftereffects', name: 'Adobe After Effects', aliases: ['after effects'], category: 'motion graphics', what: 'Layer-based motion graphics and compositing with keyframes and expressions.', cost: 'Paid subscription.', ourEquivalent: 'Remotion (React components animated with interpolate/spring).' },
  { id: 'remotion', name: 'Remotion', aliases: ['remotion'], category: 'motion graphics', what: 'Write videos as React components; frames are rendered headlessly and encoded with FFmpeg.', cost: 'Free for individuals and small companies; company licence above that.', ourEquivalent: 'Already used (src/video, src/pipeline/render.ts).' },
  { id: 'ffmpeg', name: 'FFmpeg', aliases: ['ffmpeg', 'ffprobe'], category: 'developer', what: 'Command-line media toolkit: decode, filter, encode, mux, measure (loudnorm, scene detection).', cost: 'Free, open source (LGPL/GPL).', ourEquivalent: 'Already used (src/media/ffmpeg.ts).' },
  { id: 'blender', name: 'Blender', aliases: ['blender'], category: 'motion graphics', what: '3D modelling, animation, simulation and rendering suite, scriptable with Python.', cost: 'Free, open source (GPL).', ourEquivalent: 'Not used; could render 3D scenes on CPU (slow on this laptop).' },
  { id: 'obs', name: 'OBS Studio', aliases: ['obs studio', 'obs'], category: 'screen recording', what: 'Screen/camera recording and live streaming with scenes and sources.', cost: 'Free, open source (GPL).', ourEquivalent: 'Not used; free option for screen-recorded tutorials.' },
  { id: 'canva', name: 'Canva', aliases: ['canva'], category: 'design', what: 'Browser design tool with templates for thumbnails, posts and simple videos.', cost: 'Free tier; Pro is paid.', ourEquivalent: 'Thumbnails rendered by Remotion (renderPoster) from code.' },
  { id: 'photoshop', name: 'Adobe Photoshop', aliases: ['photoshop'], category: 'design', what: 'Raster image editor with layers, masks and generative fill.', cost: 'Paid subscription.', ourEquivalent: 'Code-made thumbnails; free option: GIMP / Photopea.' },
  { id: 'figma', name: 'Figma', aliases: ['figma'], category: 'design', what: 'Collaborative vector UI/design tool with components and auto-layout.', cost: 'Free starter plan; paid team plans.', ourEquivalent: 'Not used.' },
  // AI video / image / voice
  { id: 'runway', name: 'Runway', aliases: ['Runway', 'RunwayML', 'Gen-3', 'Gen-4'], caseSensitive: true, category: 'AI video', what: 'Hosted text/image-to-video generation and AI editing tools.', cost: 'Limited free credits; paid plans.', ourEquivalent: 'Free option in D-066: Hugging Face ZeroGPU image-to-video (small daily quota) or local motion from stills.' },
  { id: 'pika', name: 'Pika', aliases: ['Pika', 'Pika Labs'], caseSensitive: true, category: 'AI video', what: 'Hosted text/image-to-video generator.', cost: 'Limited free credits; paid plans.', ourEquivalent: 'See Runway row.' },
  { id: 'kling', name: 'Kling', aliases: ['kling'], category: 'AI video', what: 'Hosted text/image-to-video model.', cost: 'Daily free credits (varies); paid plans.', ourEquivalent: 'See Runway row.' },
  { id: 'sora', name: 'Sora', aliases: ['Sora'], caseSensitive: true, category: 'AI video', what: 'OpenAI text-to-video model.', cost: 'Paid (ChatGPT plans).', ourEquivalent: 'See Runway row.' },
  { id: 'veo', name: 'Google Veo', aliases: ['Veo', 'Veo 3', 'Veo 2'], caseSensitive: true, category: 'AI video', what: 'Google text-to-video model (also in YouTube Shorts tools).', cost: 'Paid / limited free access depending on product.', ourEquivalent: 'See Runway row.' },
  { id: 'luma', name: 'Luma Dream Machine', aliases: ['dream machine', 'Luma'], caseSensitive: true, category: 'AI video', what: 'Hosted image/text-to-video model.', cost: 'Limited free; paid plans.', ourEquivalent: 'See Runway row.' },
  { id: 'heygen', name: 'HeyGen', aliases: ['heygen'], category: 'AI video', what: 'AI talking-avatar videos from a script.', cost: 'Paid plans; small free trial.', ourEquivalent: 'Not used (avatars raise disclosure and inauthentic-content risk).' },
  { id: 'midjourney', name: 'Midjourney', aliases: ['midjourney'], category: 'AI image', what: 'Hosted text-to-image model, prompted through Discord or web.', cost: 'Paid subscription.', ourEquivalent: 'Cloudflare Workers AI FLUX-1-schnell (free daily neurons), src/images/sources.ts.' },
  { id: 'dalle', name: 'DALL·E / GPT image', aliases: ['dall-e', 'dalle', 'gpt-image'], category: 'AI image', what: 'OpenAI text-to-image models.', cost: 'Paid API / ChatGPT plans.', ourEquivalent: 'Cloudflare FLUX (free tier).' },
  { id: 'stablediffusion', name: 'Stable Diffusion', aliases: ['stable diffusion', 'sdxl', 'comfyui', 'automatic1111'], category: 'AI image', what: 'Open-weight image diffusion models, usually run in ComfyUI or A1111.', cost: 'Free weights; needs a GPU for practical speed.', ourEquivalent: 'Not local (no GPU); Cloudflare FLUX instead.' },
  { id: 'flux', name: 'FLUX', aliases: ['FLUX', 'Flux'], caseSensitive: true, category: 'AI image', what: 'Black Forest Labs image models (schnell is Apache-2.0).', cost: 'schnell weights free; hosted APIs vary.', ourEquivalent: 'Already used via Cloudflare Workers AI.' },
  { id: 'leonardo', name: 'Leonardo AI', aliases: ['leonardo ai', 'leonardo.ai'], category: 'AI image', what: 'Hosted image generation with fine-tuned models.', cost: 'Daily free tokens; paid plans.', ourEquivalent: 'Cloudflare FLUX.' },
  { id: 'elevenlabs', name: 'ElevenLabs', aliases: ['elevenlabs', 'eleven labs'], category: 'AI voice', what: 'Hosted text-to-speech and voice cloning.', cost: 'Small free tier; paid plans.', ourEquivalent: 'Local voices: Kokoro (en), OneCore (hi), Piper (te), D-067.' },
  { id: 'kokoro', name: 'Kokoro TTS', aliases: ['kokoro'], category: 'AI voice', what: 'Small open-weight TTS model (82M), runs on CPU.', cost: 'Free (Apache-2.0).', ourEquivalent: 'Already used (tools/kokoro).' },
  { id: 'whisper', name: 'Whisper', aliases: ['whisper', 'faster-whisper', 'whisper.cpp'], category: 'speech to text', what: 'OpenAI open speech-recognition model; transcribes and timestamps speech.', cost: 'Free weights (MIT).', ourEquivalent: 'Already used for reference analysis (faster-whisper, D-069).' },
  { id: 'suno', name: 'Suno', aliases: ['suno'], category: 'audio', what: 'Hosted AI music generation.', cost: 'Free tier (non-commercial); paid for commercial use.', ourEquivalent: 'YouTube Audio Library tracks (assets/music/tracks.json).' },
  // Assistants and automation
  { id: 'chatgpt', name: 'ChatGPT', aliases: ['chatgpt', 'chat gpt', 'gpt-4', 'gpt-4o', 'gpt-5', 'openai'], category: 'AI assistant', what: 'OpenAI chat assistant / API for writing, coding and analysis.', cost: 'Free tier; paid plans and API.', ourEquivalent: 'Claude Code acts as the agent in this repo.' },
  { id: 'claude', name: 'Claude', aliases: ['Claude', 'Claude Code', 'Anthropic'], caseSensitive: true, category: 'AI assistant', what: 'Anthropic assistant; Claude Code edits and runs code in a repository.', cost: 'Paid plans; limited free.', ourEquivalent: 'Used as the implementation agent (CLAUDE.md).' },
  { id: 'gemini', name: 'Gemini', aliases: ['Gemini'], caseSensitive: true, category: 'AI assistant', what: 'Google assistant / API.', cost: 'Free tier; paid plans.', ourEquivalent: 'Not used.' },
  { id: 'ollama', name: 'Ollama', aliases: ['ollama', 'lm studio', 'llama'], category: 'AI assistant', what: 'Runs open-weight language models locally.', cost: 'Free; needs RAM (8 GB fits only small models).', ourEquivalent: 'Not used; possible local fallback for small text tasks.' },
  { id: 'n8n', name: 'n8n', aliases: ['n8n'], category: 'automation', what: 'Node-based workflow automation (self-hostable).', cost: 'Self-host free (fair-code licence); cloud paid.', ourEquivalent: 'TypeScript CLI commands + Claude Code skills.' },
  { id: 'zapier', name: 'Zapier', aliases: ['zapier'], category: 'automation', what: 'Hosted no-code automation between apps.', cost: 'Free tier with low limits; paid plans.', ourEquivalent: 'CLI + skills; no hosted scheduler.' },
  { id: 'make', name: 'Make (Integromat)', aliases: ['Make.com', 'Integromat'], caseSensitive: true, category: 'automation', what: 'Hosted visual automation scenarios.', cost: 'Free tier; paid plans.', ourEquivalent: 'CLI + skills.' },
  { id: 'notion', name: 'Notion', aliases: ['notion'], category: 'automation', what: 'Docs/database workspace often used as a content calendar.', cost: 'Free personal plan; paid team plans.', ourEquivalent: 'Content packages in content/projects (Git).' },
  // Developer
  { id: 'vscode', name: 'VS Code', aliases: ['vs code', 'vscode', 'visual studio code'], category: 'developer', what: 'Code editor with extensions, terminal and Git.', cost: 'Free.', ourEquivalent: 'Used for this repo.' },
  { id: 'python', name: 'Python', aliases: ['python', 'pip'], category: 'developer', what: 'Programming language; most ML tools ship as Python packages.', cost: 'Free.', ourEquivalent: 'Python 3.11 venvs in tools/ (voices, video analysis).' },
  { id: 'node', name: 'Node.js', aliases: ['node.js', 'nodejs', 'npm', 'npx'], category: 'developer', what: 'JavaScript runtime; npm installs packages.', cost: 'Free.', ourEquivalent: 'Main runtime of this repo.' },
  { id: 'github', name: 'GitHub', aliases: ['github'], category: 'developer', what: 'Git hosting with pull requests and Actions.', cost: 'Free for private repos with limits.', ourEquivalent: 'Private repo for this project.' },
  { id: 'docker', name: 'Docker', aliases: ['docker'], category: 'developer', what: 'Runs apps in containers.', cost: 'Free for personal use.', ourEquivalent: 'Not used (RAM).' },
  { id: 'huggingface', name: 'Hugging Face', aliases: ['hugging face', 'huggingface'], category: 'developer', what: 'Model hub and hosted Spaces (ZeroGPU).', cost: 'Free hub; ZeroGPU has a small daily quota.', ourEquivalent: 'Used for models (HF_TOKEN in .env.local).' },
  { id: 'cloudflare', name: 'Cloudflare Workers AI', aliases: ['cloudflare', 'workers ai'], category: 'developer', what: 'Serverless model inference (FLUX, Whisper, LLMs).', cost: 'Free daily neurons; paid above.', ourEquivalent: 'Used for AI pictures.' },
  { id: 'powershell', name: 'PowerShell / terminal', aliases: ['powershell', 'terminal', 'command prompt', 'cmd.exe'], category: 'developer', what: 'Command-line shell.', cost: 'Free.', ourEquivalent: 'Primary shell on this Windows machine.' },
  // Publishing
  { id: 'youtubestudio', name: 'YouTube Studio', aliases: ['youtube studio', 'yt studio'], category: 'publishing', what: 'Channel dashboard: uploads, analytics, monetisation, settings.', cost: 'Free.', ourEquivalent: 'Uploads via the YouTube Data API (creator-publisher MCP); Studio for checks.' },
  { id: 'vidiq', name: 'vidIQ / TubeBuddy', aliases: ['vidiq', 'tubebuddy'], category: 'publishing', what: 'Browser extensions for keyword and SEO research.', cost: 'Free tier; paid plans.', ourEquivalent: 'trend-scan command (official API).' },
  { id: 'instagram', name: 'Instagram', aliases: ['instagram', 'reels'], category: 'publishing', what: 'Short video platform (Reels).', cost: 'Free.', ourEquivalent: 'Optional Phase 5 (publish-instagram skill).' },
];

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Regex for one tool: whole-word match of any alias. */
export function toolPattern(tool: ToolInfo): RegExp {
  const alts = [...tool.aliases].sort((a, b) => b.length - a.length).map(escapeRe).join('|');
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${alts})(?![\\p{L}\\p{N}])`, tool.caseSensitive ? 'gu' : 'giu');
}
