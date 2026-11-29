import { describe, expect, it } from 'vitest';
import { flow, gaugeChart, gaugeWords, ratioColor, type Gauge } from '../src/gauges';

const g: Gauge = { n: 'Chinaz', c: 'UZ', a: 150000, src: 'grdc', y0: 1971, v: [300, 280, null, 250, 240, 230, 220, 260, 210, 200, 190], qm: 238, win: [1971, 1981], qmod: 700, dor: 120, ire: 14, reach: 1, up: 151000 };
describe('gauges', () => {
  it('says how far the model is, and why when dams and fields take the water', () => {
    const w = gaugeWords(g);
    expect(w[0]).toContain('238 m³/s');
    expect(w[0]).toContain('10 full years');
    expect(w[1]).toContain('2.9 times the measured flow');
    expect(w[2]).toContain('dams upstream can hold 120 %');
    expect(w[2]).toContain('14 % of the land upstream is irrigated');
  });
  it('flags a record outside the model period, and a match within a quarter', () => {
    const w = gaugeWords({ ...g, win: [1990, 2020], qmod: 250, dor: 0, ire: 0 });
    expect(w[1]).toContain('within a quarter');
    expect(w[1]).toContain('part of the gap is the years');
    expect(w).toHaveLength(2);
  });
  it('without a reach, no comparison', () => {
    expect(gaugeWords({ ...g, qmod: undefined })[1]).toContain('not compared');
  });
  it('colours and formats', () => {
    expect(ratioColor(null)).toBe('#8a96a0');
    expect(ratioColor(1)).toBe('rgb(236 236 228)');
    expect(ratioColor(4)).toBe('rgb(226 74 51)');
    expect(ratioColor(0.25)).toBe('rgb(58 120 230)');
    expect(ratioColor(0)).toBe('rgb(58 120 230)'); // the model has no flow here: far too low
    expect(flow(0.423)).toBe('0.42 m³/s'); expect(flow(7.31)).toBe('7.3 m³/s'); expect(flow(1234)).toBe('1,234 m³/s');
    expect(gaugeChart(g)).toContain('model: 700 m³/s');
  });
});
