// River gauges (pipeline/build_gauges.py, Caravan and GRDC-Caravan): where flow is measured, and how far the flow model
// on every river of this map (WaterGAP, 1971-2000 natural mean) is from the measurement. Pure parts in test/gauges.test.ts.
import { EXTRA_VERSION } from './limno';

export interface GaugeIndex { id: string[]; x: number[]; y: number[]; r: (number | null)[]; y0: number[]; y1: number[] }
export interface Gauge {
  n: string; c: string; a: number; src: string; y0: number; v: (number | null)[]; qm: number; win: [number, number];
  reach?: number; qmod?: number; dor?: number; ire?: number; up?: number;
}

const n0 = (x: number) => Math.round(x).toLocaleString('en-US');
/** Flow with sensible precision: 0.42, 7.3, 1,234 m³/s. */
export const flow = (q: number) => `${q < 1 ? q.toFixed(2) : q < 10 ? q.toFixed(1) : n0(q)} m³/s`;

/** Colour of model / measured: blue when the model is too low, red when too high, pale when within a quarter. */
export function ratioColor(r: number | null): string {
  if (r == null || !(r >= 0)) return '#8a96a0'; // not on the river map
  const t = r === 0 ? -1 : Math.max(-1, Math.min(1, Math.log10(r) / Math.log10(4))); // a model flow of 0 is far too low // +-1 = 4 times off
  const lerp = (x: number, y: number, k: number) => Math.round(x + (y - x) * k);
  const mid = [236, 236, 228], blue = [58, 120, 230], red = [226, 74, 51];
  const to = t < 0 ? blue : red, k = Math.min(1, Math.abs(t) / 0.6);
  return `rgb(${lerp(mid[0], to[0], k)} ${lerp(mid[1], to[1], k)} ${lerp(mid[2], to[2], k)})`;
}

export const SOURCES: Record<string, string> = {
  grdc: 'GRDC (Global Runoff Data Centre) through GRDC-Caravan', camels: 'CAMELS (United States)', camelsgb: 'CAMELS-GB',
  camelsaus: 'CAMELS-AUS', camelsbr: 'CAMELS-BR', camelscl: 'CAMELS-CL', camelsdk: 'CAMELS-DK', hysets: 'HYSETS (North America)',
  lamah: 'LamaH-CE (Central Europe)', camelsch: 'CAMELS-CH', camelsde: 'CAMELS-DE', camelsind: 'CAMELS-IND', camelsfr: 'CAMELS-FR', camelsse: 'CAMELS-SE',
};

/** Measured against modelled, in words, with the likely reason when the model is far too high. */
export function gaugeWords(g: Gauge): string[] {
  const years = g.v.filter((x) => x != null).length;
  const period = `${g.win[0]}–${g.win[1]}`;
  const out = [`Measured here: ${flow(g.qm)} on average over ${period} (${years} full years of daily data between ${g.y0} and ${g.y0 + g.v.length - 1}).`];
  if (g.qmod == null) { out.push('The gauge could not be placed on a river of this map with the same drainage area, so the model is not compared here.'); return out; }
  if (!(g.qm > 0.01) || !(g.qmod > 0)) {
    out.push(g.qmod > 0 ? `The flow model behind this map (WaterGAP, natural flow 1971–2000) gives ${flow(g.qmod)}, where the gauge measured almost none.`
      : `The flow model behind this map (WaterGAP, natural flow 1971–2000) gives no flow at all here.`);
    return out;
  }
  const r = g.qmod / g.qm;
  const same = g.win[0] >= 1971 && g.win[1] <= 2000;
  const when = same ? '' : ' (the model is for 1971–2000, the measurements are not, so part of the gap is the years)';
  const how = r >= 0.8 && r <= 1.25 ? 'within a quarter of the measurement'
    : r > 1 ? `${r < 10 ? r.toFixed(1) : n0(r)} times the measured flow` : `${(1 / r).toFixed(1)} times less than measured`;
  out.push(`The flow model behind this map (WaterGAP, natural flow 1971–2000) gives ${flow(g.qmod)}: ${how}${when}.`);
  if (r > 1.25 && ((g.dor ?? 0) >= 10 || (g.ire ?? 0) >= 5)) {
    const why = [(g.dor ?? 0) >= 10 ? `dams upstream can hold ${g.dor} % of a year's flow` : '', (g.ire ?? 0) >= 5 ? `${g.ire} % of the land upstream is irrigated` : ''].filter(Boolean).join(' and ');
    out.push(`Here ${why}: water the model leaves in the river is stored, evaporated or spread on fields.`);
  }
  return out;
}

/** Yearly mean flow from zero, scale on the left, the year and value on hover; the model as a dashed line. */
export function gaugeChart(g: Gauge, width = 300, height = 84): string {
  const vals = g.v.filter((x): x is number => x != null);
  if (!vals.length) return '';
  const L = 58, T = 6, B = 6, n = g.v.length;
  const hi = Math.max(...vals, g.qmod ?? 0) || 1;
  const X = (i: number) => (n === 1 ? (L + width) / 2 : L + 4 + (i / (n - 1)) * (width - L - 8));
  const Y = (v: number) => height - B - (v / hi) * (height - T - B);
  let d = '', pen = false, dots = '';
  g.v.forEach((v, i) => {
    if (v == null) { pen = false; return; }
    d += `${pen ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`; pen = true;
    dots += `<circle cx="${X(i).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="2.2" fill-opacity="0"><title>${g.y0 + i}: ${flow(v)}</title></circle>`;
  });
  const model = g.qmod != null ? `<line x1="${L}" x2="${width}" y1="${Y(g.qmod).toFixed(1)}" y2="${Y(g.qmod).toFixed(1)}" stroke="#ff9f1c" stroke-width="1.4" stroke-dasharray="4 3"><title>model: ${flow(g.qmod)}</title></line>` : '';
  const axis = `<g font-size="10" fill="currentColor" fill-opacity="0.7" text-anchor="end"><text x="${L - 4}" y="${Y(hi) + 4}">${flow(hi)}</text><text x="${L - 4}" y="${Y(0)}">0</text></g><line x1="${L}" x2="${width}" y1="${Y(0)}" y2="${Y(0)}" stroke="currentColor" stroke-opacity="0.3"/>`;
  return `<svg viewBox="0 0 ${width} ${height}" width="100%" height="${height}" role="img" aria-label="Measured yearly mean flow, ${g.y0} to ${g.y0 + n - 1}, up to ${flow(hi)}">${axis}${model}<path d="${d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><g fill="currentColor">${dots}</g></svg>`;
}

let index: Promise<GaugeIndex | null> | null = null;
export function gaugeIndex(base: string): Promise<GaugeIndex | null> {
  index ??= fetch(`${base}v2/gauges.json?v=${EXTRA_VERSION}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  return index;
}
/** GeoJSON points for the map, with the colour precomputed. */
export function gaugeFeatures(ix: GaugeIndex): GeoJSON.FeatureCollection {
  return { type: 'FeatureCollection', features: ix.id.map((id, i) => ({ type: 'Feature', id: i, properties: { g: id, i, c: ratioColor(ix.r[i]) },
    geometry: { type: 'Point', coordinates: [ix.x[i] / 1000, ix.y[i] / 1000] } })) };
}
const cache = new Map<string, Promise<Record<string, Gauge>>>();
export async function gaugeRecord(base: string, gid: string, i: number): Promise<Gauge | null> {
  const url = `${base}v2/gauge/${String(i % 64).padStart(3, '0')}.json?v=${EXTRA_VERSION}`;
  let p = cache.get(url);
  if (!p) { p = fetch(url).then((r) => (r.ok ? r.json() : {})).catch(() => ({})); cache.set(url, p); }
  return (await p)[gid] ?? null;
}
