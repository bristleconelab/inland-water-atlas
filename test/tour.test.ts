import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHAPTERS } from '../src/tour-chapters';

const stats = JSON.parse(readFileSync('public/data/stats.json', 'utf8'));
const text = CHAPTERS.map((c) => c.text).join(' ');
const f = (n: number) => n.toLocaleString('en-US');

describe('tour', () => {
  it('quotes the headline numbers as they are in stats.json', () => {
    expect(text).toContain(f(stats.lakes));
    expect(text).toContain(f(stats.published));
    expect(text).toContain(`${(100 * stats.published / stats.lakes).toFixed(1)} %`);
    expect(text).toContain(f(stats.endorheicLakes));
  });
  it('has a unique id per chapter and one place to look at', () => {
    expect(new Set(CHAPTERS.map((c) => c.id)).size).toBe(CHAPTERS.length);
    for (const c of CHAPTERS) expect([c.camera, c.lake, c.river, c.reach].filter(Boolean)).toHaveLength(1);
  });
  it('quotes Canada as 62 % of all lakes', () => {
    expect(text).toContain('879,987');
    expect(Math.round(879987 / stats.lakes * 100)).toBe(62);
  });
});
