# Method

How each number in the atlas is made. The code is in `pipeline/` (run on a Linux server, in this order:
`build_lakes.py`, `build_flow.py`, `build_rivers.py`, `build_search.py`, `build_search_rivers.py`, `build_shape.py`,
`build_basins.py`, `build_levels.py`, `build_tiles.sh`, `split_pmtiles.mjs`) and in `src/` (computed in the browser).
What was checked and how is in [validation.md](validation.md).

## Lakes and the evidence for their depth (`build_lakes.py`)

- Lakes: HydroLAKES v1.0, all 1,427,688 lakes of at least 10 ha.
- **Depth published** (tier 3): HydroLAKES took the volume from the literature (`Vol_src` 1) or from the GRanD dam
  register (`Vol_src` 2), or Wikidata gives a depth (P4511) for the item whose point lies inside the lake. Deprecated
  statements are dropped; if an item has a preferred statement, only preferred ones count; several values of one kind
  (mean, maximum, not given, from the "criterion used" qualifier P1013) give their median. `wr` records whether every
  depth statement cites a source (prov:wasDerivedFrom).
- **Seen from space** (tier 2): 3D-LAKES L1 has at least two observed levels; the band is max - min of the observed
  elevations.
- **Model only** (tier 1): neither.
- Consistency check (`src/lake.ts`): a published single depth below the mean depth implied by a published volume, or
  more than 4 times it, is flagged (most lakes have a maximum 1.5 to 4 times their mean; volume development 0.75 to 2).

## Where water goes (`build_flow.py`, `seas.py`)

A lake joins HydroRIVERS at the reach nearest to its pour point within 0.02 degrees; its path follows `NEXT_DOWN` to
the outlet and is simplified to 0.02 degrees; its length is `DIST_DN_KM`. Inland outlets (`ENDORHEIC`) are named
after the largest HydroLAKES lake within 0.05 degrees of the outlet. Coastal outlets: an outlet within 2.5 degrees of a
Natural Earth 1:10m marine area is a river mouth; if that area is itself a river mouth or estuary (name with River, Rio,
Canal, Boca, Estuary or Delta, or class "river"), the name is that of the real sea nearest to the area (within 8
degrees), the one it opens into.

## Water over time (`build_flow.py`, `src/v2.ts`, `src/trend.ts`)

GloLakes v1.1 monthly storage (million m³): negative values dropped; the incomplete last year dropped; for each lake,
the mean of each calendar month; yearly value = median of (month - its calendar mean) over the year + the lake's
median, for years with at least 3 months, clipped at zero; lakes with at least 5 such years.

- Summary sentence: medians of the first and the last five years with a value; "comes and goes" when the coefficient
  of variation exceeds 0.6 and |Spearman rho| (year, value) is below 0.5; "almost empty / almost no water left" when
  one end is below 5 % of the peak.
- Trend (10 years or more, not for "comes and goes"): Theil-Sen slope (median of pairwise slopes) with the 95 %
  interval from the ordered slopes at (N' -+ C)/2, C = 1.96 sqrt(Var S) (Sen 1968; Gilbert 1987); Mann-Kendall S with
  the variance corrected for ties and for autocorrelation (Hamed and Rao 1998: lags of the ranks of the detrended
  series with |rho_k| > 1.96 / sqrt(n), factor floored at 1); two-sided normal p with continuity correction. The slope
  is stated as a share of the lake's median volume a decade.

## Water level of the largest lakes (`build_levels.py`, `src/levels.ts`)

NASA GSFC Global Water Monitor (G-REALM) 10-day product: passes with a height variation flagged missing (999.99) or
an error of 99.999 are dropped; yearly median of the height variation for years with at least 3 passes, the
incomplete last year dropped; series of at least 5 years. A target is matched to the HydroLAKES lake holding its
mid-point (else the nearest within 0.05 degrees); of several targets in one lake, the one with the most passes. Trend
as above, in centimetres a decade.

## Lake-bed shape and the model's error (`build_shape.py`, `src/shape.ts`)

GLOBathy gives, for every lake, A = a h^b (km², h in m above the bottom) up to its maximum depth; the chart plots area
against depth below the surface. 3D-LAKES L1 levels (at least 3) are drawn as points: depth below the highest level
seen, at most 12 evenly spaced. Model error: GLOBathy's maximum depth over a Wikidata maximum depth (criterion
"maximum"); lakes where the two are equal within 0.5 m are listed but left out (GLOBathy uses the published value).

## How a lake holds its water (`build_extra.py`, `src/limno.ts`)

From HydroLAKES for every lake: shoreline length and shoreline development D_L (`Shore_dev`, 1 for a circle),
residence time τ (`Res_time`, days: volume over mean outflow, both modelled for most lakes), catchment area and mean
outflow. Derived in the page: volume development D_V = 3 z̄ / z_max (Håkanson 2004; the depths come from a published
mean and maximum, else the mean from a published volume with a published maximum, or with a published depth of no
stated kind that is at least 1.2 times that mean, else GLOBathy), relative depth z_r = 50 z_max √π / √A in % of the
lake's diameter (Hutchinson 1957), and the catchment-to-lake area ratio. Each value names the depths it was made from.

## Map views (`src/modes.ts`, `scripts/build_trend.ts`, `build_extra.py`)

- **Drying or filling since 1984:** the GloLakes trend of each lake computed with the panel's own functions
  (`waterSummary`, `trend`): Theil-Sen slope as a share of the lake's median volume a decade; a fall or rise is "clear"
  when the Hamed-Rao corrected Mann-Kendall p is below 0.05 and the 95 % interval excludes zero; lakes whose water
  comes and goes get no trend. 17,502 of 20,807 lakes: 1,290 falling, 2,748 rising.
- **No way to the sea:** a lake whose outlet lies in a HydroBASINS level 8 unit with `ENDO` above 0, or in a main basin
  whose outlet unit touches the Caspian (HydroSHEDS maps the Caspian as ocean, so without this the Volga, Ural and Kura
  basins would count as draining to the sea): 48,818 lakes.
- **Natural lake or reservoir:** HydroLAKES `Lake_type` (1 lake, 2 reservoir, 3 lake with a dam).
- **How wrong the depth model is:** as below.

A step change in a lake's water (Pettitt 1979; p ≈ 2 exp(-6K²/(n³+n²)), p < 0.05) is reported with the first year
after it and the medians on both sides; a steady trend also produces one, so the text does not name a cause.

## River profiles, dams and irrigation (`build_extra.py`, `src/profile.ts`)

RiverATLAS v1.0 (Linke et al. 2019) carries HydroRIVERS' reach ids. For each named river, the main stem runs from the
farthest top of its named reaches, up its largest branch while that branch has no other name (as its length is
counted), down to its end. Along it, at most 160 evenly spaced reaches: elevation (`ele_mt_cmn`, the lowest ground in
the reach's catchment), natural flow (`dis_m3_pyr`) and degree of regulation (`dor_pc_pva` / 10: the share of a year's
flow that the GRanD reservoirs upstream can hold, capped at 1000 %; Lehner et al. 2011). The irrigated share of the
basin above the end is `ire_pc_use`. Lakes and reservoirs on the river: HydroLAKES outlets of lakes of 1 km² or more
(and all reservoirs) within 0.01 degrees of a main-stem reach. Every profile's length is within 10 % of its river's.

## Names in other languages (`build_extra.py`, `build_search*.py`)

Wikidata labels and other names, in Uzbek, Russian, Kazakh, Kyrgyz, Tajik, Turkmen, Mongolian, Chinese, Japanese,
Korean, Arabic, Persian, Turkish, Hindi, Spanish, Portuguese, French, German, Italian, Finnish, Swedish, Norwegian,
Polish and English, for the lakes and rivers matched to an item: up to 8 per lake or river that fold to something new.
A lake also answers to up to 4 names of the lake its item is part of (P361), or of a Wikidata lake that matched no
polygon (its point now on dry bed, like the Aral Sea's) whose point lies within 0.5 degrees and whose English name
shares a word with it. Search folds accents and every apostrophe (Issiqkoʻl = Issiqko'l).

## River gauges (`build_gauges.py`, `src/gauges.ts`)

Daily streamflow from Caravan v1.5 (Kratzert et al. 2023; CAMELS US, GB, AUS, BR, CL and HYSETS) and GRDC-Caravan v0.6
(Färber et al. 2025), read straight from the archives. Left out for their licence terms (derived yearly means and model
ratios must stay reusable under CC BY): LamaH-CE (CC BY-SA 4.0) and the GRDC stations of Brazil (CC BY-ND), the Czech
Republic (CC BY-NC-ND) and Belgium (non-commercial); a station in two collections (same place within 0.01 degree,
area within 5 %) is kept once, from GRDC. Flow in mm/day over the catchment is turned into m³/s (× area / 86.4);
a year counts with at least 330 days of data, a gauge with at least 5 such years. Each gauge is placed on the
HydroRIVERS reach within 0.05 degrees whose drainage area is closest to the gauge's catchment, if within a factor of
1.25. The model value is RiverATLAS `dis_m3_pyr` (WaterGAP natural mean, 1971–2000), compared with the measured mean
over 1971–2000 when the gauge has 10 full years in it, else over its whole record (said so in the panel, and left out
of the statistics). WaterGAP was calibrated against measured flow at about 1,300 GRDC gauges (Müller Schmied et al.
2014), so agreement at those is partly by construction; the panel says so.

## Background (`src/basemap.ts`)

NASA Blue Marble to zoom 8 fades into Sentinel-2 cloudless 2016 (EOX, 10 m) between zoom 6 and 8. Relief is a
hillshade of Terrain Tiles on AWS (Terrarium encoding), which also carry the optional 3D surface (exaggeration 1.5).
Borders (admin level 2, and 4 from zoom 5) and town names come from OpenFreeMap vector tiles. All are fetched from the
providers' servers by the browser; none needs a key.

## Guided tour (`src/tour.ts`, `src/tour-chapters.ts`)

Twelve stops, loaded only when started (`#tour=N` opens stop N). The numbers in its text are checked against
`public/data/stats.json` and the build outputs in `test/tour.test.ts`.

## Catchments (`build_basins.py`)

HydroBASINS v1c level 8: the unit holding a lake's pour point (or a river's outlet, nearest within 0.05 degrees) and
all units upstream through `NEXT_DOWN`, merged (coverage union, else a union snapped to 0.001 degrees) and simplified
to 0.02 degrees, exterior rings only. The area shown is HydroLAKES `Wshd_area` or HydroRIVERS `UPLAND_SKM`; "lakes in
it" counts HydroLAKES pour points in the units.

## Rivers (`build_rivers.py`)

See the README ("How it is built"): SWORD v17c names matched onto HydroRIVERS reaches (three points per reach, within
0.015 degrees, drainage area within a factor of 3), name keys, joining of spellings (co-occurrence, near-identical
neighbours, Wikidata labels), smoothing at confluences, gap filling, main-stem rejoining, headwater extension from the
farthest top, and the Wikidata item scored by articles and distance. Lengths are measured along HydroRIVERS; flows are
WaterGAP 1971-2000 means in HydroRIVERS.

## SWOT water level at a point (`src/river.ts`)

PO.DAAC Hydrocron, SWOT L2 HR River Single Pass, for the SWORD reach SWOT has measured most often near the clicked
HydroRIVERS reach: passes with `reach_q` above 1, `ice_clim_f` 2, or `wse_u` above 1 m are dropped, and so are heights
more than max(10 MAD, 10 m) from the median. Heights are above the EGM2008 geoid.

## Limits

- A Wikidata depth can be wrong (Titicaca is recorded as 489 m without saying mean or maximum; the literature gives
  about 280 m at the deepest; the panel now flags it) or can belong to a nearby water body. Each lake links to its item
  so it can be checked.
- 3D-LAKES "seen" means the shape of the top of the bed over the range the water level moved; the full depth is still
  extrapolated.
- HydroLAKES outlines date from around 2000 (the Aral Sea is drawn larger than today).
- River paths follow the river network, not the real hydrology of every lake: a terminal lake next to a river (the
  Narran Lakes, say) is drawn as draining into it, and 31,180 of the 264,517 lakes considered are more than about 2 km
  from any mapped river and get no path.
- River names come from OpenStreetMap through SWORD and only for rivers about 30 m wide or more. Some rivers are still
  split or mislabelled (a stretch of the Amazon carries the name of a tributary, Arapiuns), and delta branches are
  named as rivers of their own (the Danube "flows into" the Kiliia branch).
- River lengths are measured along HydroRIVERS from the farthest source the network reaches; they differ from textbook
  lengths, which follow other conventions. River flows are modelled long-term averages (WaterGAP, 1971–2000), not gauge
  readings, and they do not take out what dams and irrigation use: far less reaches the Aral Sea through the Amu Darya
  than the panel's number.
- SWOT water levels are heights above the EGM2008 geoid from single passes. Passes with quality flag 2 or worse, over
  ice, or with an uncertainty over 1 m are dropped, and so are heights both more than 10 median absolute deviations and
  more than 10 m from the rest (a bank or a bridge); real floods of several metres stay in. Some noise remains. SWORD's
  own per-stretch level range is not shown: it includes poor passes (6.7 m for the Rhône, against 0.5 m in the
  filtered passes at Avignon).
- Catchment outlines are made of HydroBASINS level-8 units, a few hundred km² each, so they are rough near the outlet,
  and a big lake with several inflows shows the catchment of the unit at its outlet only (the Caspian's outline is the
  Volga's; its area, 1.4 million km², is HydroLAKES' own and complete).
- GLOBathy is itself a model; for 44 lakes it uses a published maximum depth, and those are left out of the model
  error figures.
- GloLakes leaves out the largest lakes (the Caspian, the Great Lakes, Baikal and others), so they have no water
  record here. Its volumes come mostly from the lake's extent in Landsat images; the year-to-year ups and downs are
  more reliable than the absolute amount.

## Running it locally

```sh
npm install
python3 scripts/tiles_server.py ../lakes-atlas-tiles 5401 & # the tile pieces with CORS (any static server will do)
VITE_TILES=http://127.0.0.1:5401/ npx vite --port 5499
npm test                                                     # depth evidence and checks, search, flow, water and river wording, SWOT filtering
```

The pipeline runs on a Linux server from the project data folder; each `pipeline/*.py` says how to run it in its docstring.
