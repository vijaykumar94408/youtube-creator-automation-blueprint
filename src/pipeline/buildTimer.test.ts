import { describe, expect, it } from 'vitest';
import { hms, timerAudioFilter, timerPhases, timerVideoFilter, type TimerSpec } from './buildTimer.js';

const spec: TimerSpec = { focusMin: 25, breakMin: 5, cycles: 4, trackIds: ['snowfall'], colors: ['1e3a8a', '0f766e'] };

describe('timer', () => {
  it('lists focus and break phases with chapter times', () => {
    const p = timerPhases(spec);
    expect(p).toHaveLength(8);
    expect(p[1]).toEqual({ at: 1500, label: 'Break 1' });
    expect(hms(p[7]!.at)).toBe('01:55:00');
  });

  it('writes text files and a graph ending in [v]', () => {
    const { graph, files } = timerVideoFilter(spec, 'content/projects/x/audio');
    expect(graph).toContain('textfile=content/projects/x/audio/countdown.txt');
    expect(graph.trim().endsWith('[v]')).toBe(true);
    expect(files['session.txt']).toContain('of 4');
  });

  it('mixes one delayed chime per phase', () => {
    const a = timerAudioFilter([0, 1500]);
    expect(a).toContain('asplit=2[ch0][ch1]');
    expect(a).toContain('[ch1]adelay=1500000:all=1[c1]');
    expect(a).toContain('amix=inputs=3');
  });
});
