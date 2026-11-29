"""River gauges: where river flow is measured, and how far the flow model is from the measurements.

Inputs (raw/caravan/, see pipeline/fetch.sh):
  Caravan v1.5 (Kratzert et al. 2023, Zenodo 14673536, CC BY 4.0): CAMELS (US, GB, AUS, BR, CL, ...), HYSETS, LamaH...
  GRDC-Caravan v0.6 (Färber et al. 2025, Zenodo 15349031, CC BY 4.0): GRDC stations of 25 countries.
  Both: attributes/<source>/attributes_other_<source>.csv (gauge_id, gauge_name, country, gauge_lat, gauge_lon, area
  km2) and timeseries/csv/<source>/<gauge_id>.csv (date, streamflow in mm/day, the depth of water over the catchment).
  They are read straight from the archives (zip, tar.xz), nothing is unpacked.
  HydroRIVERS / RiverATLAS v1.0 for the modelled flow (WaterGAP natural mean 1971-2000, dis_m3_pyr), the degree of
  regulation (dor_pc_pva / 10) and the irrigated share of the basin (ire_pc_use) of the reach each gauge sits on.

Matching: the reach within 0.05 degrees of the gauge whose drainage area (UPLAND_SKM) is closest to the gauge's
  catchment area, accepted only within a factor of 1.25 (else a gauge on a tributary would take the main river's flow).
Measured mean: m3/s = mm/day x area km2 / 86.4, years with at least 330 days of data. Compared with the model over
  1971-2000 when the gauge has 10 such years in it (the model's period), else over its whole record (flagged).
Outputs (out/v2/):
  gauges.json  {"id": [...], "x": [lon*1000], "y": [lat*1000], "r": [model / measured or null], "y0": [...], "y1": [...]}
  gauge/NNN.json  64 shards by the position of the gauge in gauges.json % 64: {"<gauge_id>": {n, c, a, src, y0, v
                  (yearly mean m3/s, null for short years), qm (measured mean), win [first, last year compared], qmod,
                  reach, dor, ire, up}}
  gauge_stats.json  how far the model is from the gauges, overall and by degree of regulation and irrigation.

usage (on the processing server, from the project data folder, after build_rivers.py):
  uv run --with geopandas --with pyogrio --with pyarrow python pipeline/build_gauges.py
"""
from __future__ import annotations

import io
import json
import multiprocessing as mp
import os
import re
import tarfile
import time
import zipfile
from collections import defaultdict
from pathlib import Path

import geopandas as gpd
import numpy as np
import pandas as pd
import pyogrio

RAW, OUT = Path("raw"), Path("out")
# GRDC-Caravan is CC BY 4.0 as a whole, but lists each country's own terms (licenses/grdc/LicensesCaravan.xlsx): no
# derivatives for Brazil (CC BY-ND 3.0) and the Czech Republic (CC BY-NC-ND 3.0 CZ), non-commercial only for Belgium.
# Yearly means and model ratios are derivatives, and these files are meant to be reusable under CC BY: left out.
GRDC_EXCLUDE = {"Brazil", "Czech Republic", "Belgium"}
# Caravan's sources are CC BY 4.0 or the UK Open Government Licence (CAMELS-GB), except LamaH-CE, CC BY-SA 4.0: its
# share-alike terms would bind these files, so it is left out too (Caravan licenses/<source>/license_<source>.md).
CARAVAN_EXCLUDE = {"lamah"}
SHARDS = 64
MIN_DAYS = 330
GRDC_ZIP = RAW / "caravan/GRDC_Caravan_extension_csv.zip"
CARAVAN_TAR = RAW / "caravan/Caravan-csv.tar.xz"
TS = re.compile(r"timeseries/csv/([^/]+)/([^/]+)\.csv$")
ATTR = re.compile(r"attributes/([^/]+)/attributes_other_[^/]+\.csv$")


def yearly(raw: bytes) -> tuple[int, list] | None:
    """Daily streamflow (mm/day) -> first year and yearly means (mm/day), None for years under MIN_DAYS days."""
    d = pd.read_csv(io.BytesIO(raw), usecols=["date", "streamflow"])
    d = d.dropna(subset=["streamflow"])
    if d.empty:
        return None
    t = pd.to_datetime(d["date"], format="%Y-%m-%d", errors="coerce")
    if t.isna().mean() > 0.5:
        t = pd.to_datetime(d["date"], format="%d.%m.%Y", errors="coerce")
    d = d.assign(y=t.dt.year).dropna(subset=["y"])
    d = d[d["streamflow"] >= 0]
    g = d.groupby("y")["streamflow"].agg(["mean", "size"])
    if g.empty:
        return None
    y0, y1 = int(g.index.min()), int(g.index.max())
    v = [None] * (y1 - y0 + 1)
    for y, (m, n) in g.iterrows():
        if n >= MIN_DAYS:
            v[int(y) - y0] = float(m)
    return y0, v


def grdc_member(name: str) -> tuple[str, tuple | None]:
    with zipfile.ZipFile(GRDC_ZIP) as z:
        return TS.search(name).group(2), yearly(z.read(name))


def read_grdc() -> tuple[pd.DataFrame, dict]:
    with zipfile.ZipFile(GRDC_ZIP) as z:
        names = z.namelist()
        attrs = pd.concat([pd.read_csv(z.open(n)).assign(src=ATTR.search(n).group(1)) for n in names if ATTR.search(n)], ignore_index=True)
        lic = [n for n in names if "licen" in n.lower()]
    print(f"GRDC-Caravan: {len(attrs):,} gauges; licence files {lic}", flush=True)
    out_ = attrs["country"].isin(GRDC_EXCLUDE)
    print(f"  left out for their licence terms: {int(out_.sum()):,} ({attrs.loc[out_, 'country'].value_counts().to_dict()})", flush=True)
    attrs = attrs[~out_]
    keep = set(attrs["gauge_id"])
    series = [n for n in names if (m := TS.search(n)) and m.group(2) in keep]
    with mp.get_context("fork").Pool(16) as pool:
        out = dict(pool.map(grdc_member, series, chunksize=20))
    return attrs, out


def read_caravan() -> tuple[pd.DataFrame, dict]:
    attrs, out = [], {}
    with tarfile.open(CARAVAN_TAR, "r|xz") as tar:  # a stream: one pass, in archive order
        for m in tar:
            if not m.isfile():
                continue
            if ATTR.search(m.name):
                attrs.append(pd.read_csv(tar.extractfile(m)).assign(src=ATTR.search(m.name).group(1)))
            elif (s := TS.search(m.name)) and s.group(1) not in CARAVAN_EXCLUDE:
                out[s.group(2)] = yearly(tar.extractfile(m).read())
                if len(out) % 1000 == 0:
                    print(f"  Caravan series read: {len(out):,}", flush=True)
            elif "licen" in m.name.lower():
                print(f"  licence file: {m.name}", flush=True)
    a = pd.concat(attrs, ignore_index=True)
    a = a[(a["src"] != "grdc") & ~a["src"].isin(CARAVAN_EXCLUDE)]  # GRDC-Caravan, read above, is newer
    print(f"Caravan: {len(a):,} gauges", flush=True)
    return a, out


def main() -> None:
    t0 = time.time()
    ga, gs = read_grdc()
    skip = os.environ.get("CARAVAN_SKIP") or not CARAVAN_TAR.exists()  # CARAVAN_SKIP=1: GRDC-Caravan only (a test run)
    ca, cs = (pd.DataFrame(columns=ga.columns), {}) if skip else read_caravan()
    attrs = pd.concat([ga, ca], ignore_index=True)
    series = {**cs, **gs}
    attrs = attrs[attrs["gauge_id"].isin([k for k, v in series.items() if v])]
    for c in ("gauge_lat", "gauge_lon", "area"):  # numbers (a concat with an empty frame leaves objects)
        attrs[c] = pd.to_numeric(attrs[c], errors="coerce")
    attrs = attrs.dropna(subset=["gauge_lat", "gauge_lon", "area"])
    attrs = attrs[attrs["area"] > 0].drop_duplicates("gauge_id")
    # one station in two collections (a GRDC station also in CAMELS): same place within 0.01 degree and area within 5 %
    attrs = attrs.sort_values("src", key=lambda s: s != "grdc").reset_index(drop=True)
    key = (attrs["gauge_lat"].round(2).astype(str) + "," + attrs["gauge_lon"].round(2).astype(str))
    dup = key.duplicated() & attrs.groupby(key)["area"].transform(lambda a: (a.max() / a.min()) < 1.05).astype(bool)
    attrs = attrs[~dup].reset_index(drop=True)
    print(f"gauges with a series: {len(attrs):,} ({int(dup.sum()):,} duplicates dropped) ({time.time() - t0:.0f} s)", flush=True)

    # the reach each gauge is on
    rv = pyogrio.read_dataframe(RAW / "hydroatlas/RiverATLAS_v10.gdb", columns=["HYRIV_ID", "UPLAND_SKM", "dis_m3_pyr", "dor_pc_pva", "ire_pc_use"],
                                where="UPLAND_SKM >= 10")  # the where field is among the columns read (else 0 rows)
    pts = gpd.GeoDataFrame(attrs[["gauge_id", "area"]], geometry=gpd.points_from_xy(attrs["gauge_lon"], attrs["gauge_lat"]), crs="EPSG:4326")
    near = gpd.sjoin(pts, gpd.GeoDataFrame(rv, geometry=rv.geometry, crs="EPSG:4326"), predicate="dwithin", distance=0.05)
    near["fit"] = np.abs(np.log(near["UPLAND_SKM"].astype(float) / near["area"].astype(float)))
    near = near.sort_values("fit").drop_duplicates("gauge_id")
    near = near[near["fit"] <= np.log(1.25)].set_index("gauge_id")
    print(f"gauges on a HydroRIVERS reach: {len(near):,} of {len(attrs):,} ({time.time() - t0:.0f} s)", flush=True)

    recs, rows = {}, []
    for a in attrs.itertuples(index=False):
        y0, v = series[a.gauge_id]
        k = a.area / 86.4  # mm/day over the catchment -> m3/s
        q = [None if x is None else round(x * k, 3) for x in v]
        full = [(y0 + i, x) for i, x in enumerate(q) if x is not None]
        if len(full) < 5:
            continue
        win = [(y, x) for y, x in full if 1971 <= y <= 2000]
        use = win if len(win) >= 10 else full
        qm = float(np.mean([x for _, x in use]))
        rec = {"n": a.gauge_name if isinstance(a.gauge_name, str) else "", "c": a.country if isinstance(a.country, str) else "",
               "a": round(float(a.area)), "src": a.src, "y0": y0, "v": q, "qm": round(qm, 3), "win": [use[0][0], use[-1][0]]}
        r = None
        if a.gauge_id in near.index:
            m = near.loc[a.gauge_id]
            rec.update({"reach": int(m["HYRIV_ID"]), "qmod": round(float(m["dis_m3_pyr"]), 3), "dor": round(float(m["dor_pc_pva"]) / 10, 1),
                        "ire": round(float(m["ire_pc_use"]), 1), "up": round(float(m["UPLAND_SKM"]))})
            if qm > 0.01:
                r = rec["qmod"] / qm
        recs[a.gauge_id] = rec
        rows.append((a.gauge_id, a.gauge_lon, a.gauge_lat, r, full[0][0], full[-1][0], len(win) >= 10))

    g = {"id": [r[0] for r in rows], "x": [round(r[1] * 1000) for r in rows], "y": [round(r[2] * 1000) for r in rows],
         "r": [None if r[3] is None else round(r[3], 3) for r in rows], "y0": [r[4] for r in rows], "y1": [r[5] for r in rows]}
    (OUT / "v2").mkdir(parents=True, exist_ok=True)
    (OUT / "v2/gauges.json").write_text(json.dumps(g, separators=(",", ":"), ensure_ascii=False, allow_nan=False))
    shards: dict[int, dict] = defaultdict(dict)
    for i, gid in enumerate(g["id"]):
        shards[i % SHARDS][gid] = recs[gid]
    d = OUT / "v2/gauge"
    d.mkdir(parents=True, exist_ok=True)
    for s in range(SHARDS):
        (d / f"{s:03d}.json").write_text(json.dumps(shards.get(s, {}), separators=(",", ":"), ensure_ascii=False, allow_nan=False))

    # how far the model is from the gauges, over the model's own period only, by regulation and irrigation
    st = pd.DataFrame([{"r": r[3], "p": r[6], **{k: recs[r[0]].get(k) for k in ("dor", "ire", "src", "c")}} for r in rows])
    st = st[st["r"].notna() & st["p"]]
    lr = np.log10(st["r"].clip(lower=1e-6))  # a model flow of 0 (34 small gauges) counts as far too low, not as missing
    def summary(sel) -> dict:
        x = lr[sel]
        return {"n": int(sel.sum()), "medianRatio": round(float(10 ** np.median(x)), 3) if sel.any() else None,
                "within25": round(float(np.mean(np.abs(x) <= np.log10(1.25))), 3) if sel.any() else None,
                "within2": round(float(np.mean(np.abs(x) <= np.log10(2))), 3) if sel.any() else None,
                "modelHigh": round(float(np.mean(x > 0)), 3) if sel.any() else None}
    stats = {"gauges": len(rows), "onReach": int(sum(1 for r in rows if r[3] is not None)), "compared1971_2000": summary(st["r"] >= 0),
             "byDOR": {lbl: summary(sel) for lbl, sel in {"<2 %": st.dor < 2, "2-10 %": (st.dor >= 2) & (st.dor < 10), "10-50 %": (st.dor >= 10) & (st.dor < 50), ">=50 %": st.dor >= 50}.items()},
             "byIrrigation": {lbl: summary(sel) for lbl, sel in {"<1 %": st.ire < 1, "1-10 %": (st.ire >= 1) & (st.ire < 10), ">=10 %": st.ire >= 10}.items()},
             "bySource": {s: summary(st.src == s) for s in sorted(st.src.unique())}}
    (OUT / "v2/gauge_stats.json").write_text(json.dumps(stats, indent=1))
    print(json.dumps({k: v for k, v in stats.items() if k != "bySource"}, indent=1))
    print(f"done ({time.time() - t0:.0f} s)")


if __name__ == "__main__":
    main()
