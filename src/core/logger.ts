import { appendFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { redact } from './redact.js';

/**
 * Minimal logger.
 * - Human-readable lines go to stderr (so stdout stays clean for command output / --json).
 * - Every entry is also appended as one JSON line to logs/creator-YYYY-MM-DD.jsonl (git-ignored).
 * - Data objects pass through redact(), so secret-looking fields are never written.
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
const ORDER: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

export interface Logger {
  readonly file: string | null;
  debug(message: string, data?: Record<string, unknown>): void;
  info(message: string, data?: Record<string, unknown>): void;
  warn(message: string, data?: Record<string, unknown>): void;
  error(message: string, data?: Record<string, unknown>): void;
  child(scope: string): Logger;
}

export interface LoggerOptions {
  scope?: string;
  /** Directory for the JSONL log file; null disables file logging. */
  logDir?: string | null;
  /** Lowest level shown on the console (the file always receives every level). */
  minLevel?: LogLevel;
  console?: boolean;
  now?: () => Date;
}

export function createLogger(options: LoggerOptions = {}): Logger {
  const scope = options.scope ?? 'creator';
  const minLevel = options.minLevel ?? 'info';
  const toConsole = options.console ?? true;
  const now = options.now ?? (() => new Date());

  let file: string | null = null;
  if (options.logDir) {
    mkdirSync(options.logDir, { recursive: true });
    file = path.join(options.logDir, `creator-${now().toISOString().slice(0, 10)}.jsonl`);
  }

  const write = (level: LogLevel, message: string, data?: Record<string, unknown>) => {
    const entry = { time: now().toISOString(), level, scope, message, ...(data ? { data: redact(data) } : {}) };
    if (file) {
      try {
        appendFileSync(file, `${JSON.stringify(entry)}\n`, 'utf8');
      } catch {
        // Logging must never crash the workflow.
      }
    }
    if (toConsole && ORDER[level] >= ORDER[minLevel]) {
      process.stderr.write(`[${level}] ${scope}: ${message}\n`);
    }
  };

  return {
    file,
    debug: (m, d) => write('debug', m, d),
    info: (m, d) => write('info', m, d),
    warn: (m, d) => write('warn', m, d),
    error: (m, d) => write('error', m, d),
    child: (child) => createLogger({ ...options, scope: `${scope}:${child}` }),
  };
}
