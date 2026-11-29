// What lies under the lakes: imagery, relief, borders and places, and the 3D terrain. All free, keyless services.
// - NASA Blue Marble (GIBS, to zoom 8) blends into Sentinel-2 cloudless 2016 (EOX, CC BY 4.0, 10 m) from zoom 6 to 8,
//   so the picture stays sharp when zoomed in on a lake.
// - Relief: Terrain Tiles on AWS (Terrarium encoding, open data) as a hillshade, and as the 3D surface.
// - Borders and places: OpenFreeMap vector tiles (OpenMapTiles schema, © OpenStreetMap contributors, ODbL).
import type { LayerSpecification, Map as MlMap, SourceSpecification } from 'maplibre-gl';

export type Background = 'satellite' | 'satrelief' | 'relief';
export const BACKGROUNDS: Record<Background, string> = { satellite: 'Satellite', satrelief: 'Satellite and relief', relief: 'Relief only' };

const S2 = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg';
const DEM = 'https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png';
const OFM = 'https://tiles.openfreemap.org/planet';

export const BASE_SOURCES: Record<string, SourceSpecification> = {
  s2: { type: 'raster', tiles: [S2], tileSize: 256, minzoom: 6, maxzoom: 14,
    attribution: '<a href="https://s2maps.eu">Sentinel-2 cloudless 2016</a> by EOX (modified Copernicus data)' },
  dem: { type: 'raster-dem', tiles: [DEM], tileSize: 256, maxzoom: 14, encoding: 'terrarium',
    attribution: 'Relief: <a href="https://registry.opendata.aws/terrain-tiles/">Terrain Tiles</a> (USGS, NOAA)' },
  ofm: { type: 'vector', url: OFM, attribution: '<a href="https://openfreemap.org">OpenFreeMap</a> <a href="https://www.openmaptiles.org/">© OpenMapTiles</a>' }, // OSM is credited by the atlas source
};

// darkened and desaturated, as the Blue Marble layer, so the coloured lakes carry the picture
const DIM_PAINT = { 'raster-saturation': -0.55, 'raster-brightness-max': 0.62, 'raster-contrast': 0.1 };

/** Layers that go under the rivers and lakes. */
export const UNDER_LAYERS: LayerSpecification[] = [
  { id: 's2', type: 'raster', source: 's2', minzoom: 6, paint: { ...DIM_PAINT, 'raster-opacity': ['interpolate', ['linear'], ['zoom'], 6, 0, 8, 1] } },
  { id: 'hillshade', type: 'hillshade', source: 'dem', layout: { visibility: 'none' },
    paint: { 'hillshade-exaggeration': 0.45, 'hillshade-shadow-color': '#000000', 'hillshade-highlight-color': '#9fb4c0', 'hillshade-accent-color': '#0c1a24' } },
  { id: 'borders', type: 'line', source: 'ofm', 'source-layer': 'boundary', minzoom: 2,
    filter: ['all', ['<=', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
    paint: { 'line-color': '#e8eef1', 'line-opacity': ['interpolate', ['linear'], ['zoom'], 2, 0.25, 8, 0.45], 'line-width': ['interpolate', ['linear'], ['zoom'], 2, 0.5, 10, 1.2],
      'line-dasharray': ['case', ['==', ['get', 'disputed'], 1], ['literal', [2, 2]], ['literal', [1, 0]]] } },
  { id: 'regions', type: 'line', source: 'ofm', 'source-layer': 'boundary', minzoom: 5,
    filter: ['all', ['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]],
    paint: { 'line-color': '#e8eef1', 'line-opacity': 0.22, 'line-width': 0.6, 'line-dasharray': [3, 2] } },
];
/** Place names, above the lakes but under the lake and river names. */
export const PLACE_LAYER: LayerSpecification = {
  id: 'places', type: 'symbol', source: 'ofm', 'source-layer': 'place', minzoom: 4,
  filter: ['match', ['get', 'class'], ['city', 'town'], true, false],
  layout: {
    'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']], 'text-font': ['Noto Sans Regular'],
    'text-size': ['interpolate', ['linear'], ['zoom'], 4, 10, 10, 13], 'symbol-sort-key': ['coalesce', ['get', 'rank'], 99], 'text-padding': 8,
    'text-variable-anchor': ['top', 'bottom', 'left', 'right'], 'text-radial-offset': 0.4,
  },
  paint: { 'text-color': '#cfd8dd', 'text-halo-color': '#0c1a24', 'text-halo-width': 1.2, 'text-opacity': 0.85 },
};

/** Satellite, satellite with relief shading, or relief alone (on the dark background). */
export function setBackground(map: MlMap, b: Background) {
  const sat = b !== 'relief';
  for (const id of ['earth', 's2']) map.setLayoutProperty(id, 'visibility', sat ? 'visible' : 'none');
  map.setLayoutProperty('hillshade', 'visibility', b === 'satellite' ? 'none' : 'visible');
  map.setPaintProperty('hillshade', 'hillshade-exaggeration', b === 'relief' ? 0.75 : 0.35);
}

export function setPlaces(map: MlMap, on: boolean) {
  for (const id of ['borders', 'regions', 'places']) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
}

/** Mountains in 3D: the terrain surface, and a tilt so it shows. Exaggerated 1.5 times, as is usual at this scale. */
export function setTerrain3D(map: MlMap, on: boolean) {
  map.setTerrain(on ? { source: 'dem', exaggeration: 1.5 } : null);
  map.easeTo({ pitch: on ? 60 : 0, duration: 900 });
}
