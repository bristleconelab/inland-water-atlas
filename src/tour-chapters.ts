// The guided tour: what each stop shows and says. Numbers are checked against the data in test/tour.test.ts.
import type { Mode } from './modes';

export interface Chapter {
  id: string; title: string; text: string;
  mode: Mode;
  /** river gauges on the map */
  gauges?: boolean;
  /** where to look: a camera, or a lake / river / river reach panel that frames itself */
  camera?: { center: [number, number]; zoom: number };
  lake?: { id: number; lon: number; lat: number; zoom: number };
  river?: number;
  reach?: { id: number; lon: number; lat: number; zoom: number };
}

export const CHAPTERS: Chapter[] = [
  { id: 'unknown', mode: 'evidence', camera: { center: [40, 30], zoom: 1.6 }, title: 'Most lakes have never been measured',
    text: 'This map holds 1,427,688 lakes. A depth or volume has been published for 14,110 of them, 1.0 %. Yellow: published. Blue: satellites saw the water level move. Grey: only a statistical model knows how deep they are.' },
  { id: 'sweden', mode: 'evidence', camera: { center: [16, 62], zoom: 4.6 }, title: 'Sweden has written its lakes down',
    text: 'Of Sweden\'s 22,626 lakes, 4,728 (21 %) have a published depth: the highest share of any country with more than 10,000 lakes (China comes next with 3 %). Almost all of them are depths recorded on Wikidata.' },
  { id: 'canada', mode: 'evidence', camera: { center: [-98, 60], zoom: 3.4 }, title: 'Canada has the lakes, not the numbers',
    text: 'Canada holds 879,987 of the lakes on this map, 62 % of them. A depth is published for 413. Satellites have seen a third of them rise and fall; the rest are a model\'s guess.' },
  { id: 'error', mode: 'error', camera: { center: [10, 52], zoom: 3.6 }, title: 'How wrong is the depth model?',
    text: 'Where a lake\'s deepest point is published, we can test the model every map uses (GLOBathy). For 926 such lakes it is within a factor of two for 59 %, and within a quarter for 20 %. Blue: the model is too shallow; red: too deep.' },
  { id: 'endo', mode: 'endo', camera: { center: [62, 43], zoom: 3.4 }, title: 'Water that never reaches the sea',
    text: '48,818 lakes drain into basins with no outlet: the Caspian, the Aral, Balkhash, Issyk-Kul. Their water leaves only by evaporation, so they shrink when rivers are taken for irrigation upstream.' },
  { id: 'aral', mode: 'endo', lake: { id: 13, lon: 59.84, lat: 45.19, zoom: 6.2 }, title: 'The Aral Sea',
    text: 'Once the fourth largest lake on Earth, now split in pieces. Its rivers, the Amu Darya and the Syr Darya, are held back by dams and spread over fields long before they arrive.' },
  { id: 'syrdarya', mode: 'evidence', river: 40151341, title: 'A river held back',
    text: 'The reservoirs upstream of the Syr Darya\'s end can hold 312 % of its yearly flow: more than three years of water, most of it behind the Toktogul dam on the Naryn. Its profile shows the two on the river itself, Kayrakkum and Chardara.' },
  { id: 'gauges', mode: 'evidence', gauges: true, camera: { center: [-30, 45], zoom: 1.9 }, title: 'Where rivers are measured',
    text: 'Each dot is a river gauge with five years or more of daily flow: 15,111 of them, from GRDC and Caravan. Where a gauge sits on the river map, the flow the map shows (a model) can be checked against it: over 1971–2000 the two agree within a factor of two at 83 % of 9,091 gauges. Where a tenth or more of the land upstream is irrigated, the model shows more water than the gauge at 72 % of them. Red: the model is too high; blue: too low; grey: not on the river map.' },
  { id: 'trend', mode: 'trend', camera: { center: [-100, 40], zoom: 3.2 }, title: 'Drying and filling since 1984',
    text: 'Landsat has measured the water of 20,807 lakes since 1984. Over 1984–2025, 1,290 are clearly losing water and 2,748 clearly gaining (Mann-Kendall test, corrected for carry-over from year to year).' },
  { id: 'powell', mode: 'trend', lake: { id: 802, lon: -111.43, lat: 37.02, zoom: 7.4 }, title: 'Lake Powell',
    text: 'The second largest reservoir in the United States held about 23 km³ in the mid-1980s and 6.5 km³ in 2025, after two decades of drought on the Colorado River.' },
  { id: 'swot', mode: 'evidence', reach: { id: 20527372, lon: 4.778, lat: 43.927, zoom: 7.5 }, title: 'Watching a river from space',
    text: 'Since 2023 the SWOT satellite has measured the height of rivers about 100 m wide and more. Each dot is one pass over the Rhône at Avignon, fetched from NASA when you click.' },
  { id: 'yours', mode: 'evidence', camera: { center: [40, 30], zoom: 1.6 }, title: 'Your turn',
    text: 'Click any lake or river to see what is known about it and how. Search in any of 24 languages, change what the colours show, or turn on the mountains in 3D.' },
];
