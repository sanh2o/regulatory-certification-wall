#!/usr/bin/env python3
"""Build web/data/cert_wall.json from ManufacturingAtlas knowhow.js & moats.js.

Uses node + vm.runInNewContext({ MFG: {} }) so JS objects are parsed natively
with zero regex hacks. Paths resolve via Path.home().
"""
from __future__ import annotations

import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "web" / "data" / "cert_wall.json"
SRC_DIR = Path.home() / "projects" / "ManufacturingAtlas" / "main" / "web" / "data"

NODE_LOADER = r"""
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const dir = process.argv[1];
const ctx = { MFG: {} };
vm.runInNewContext(fs.readFileSync(path.join(dir, 'knowhow.js'), 'utf8'), ctx, { filename: 'knowhow.js' });
vm.runInNewContext(fs.readFileSync(path.join(dir, 'moats.js'), 'utf8'), ctx, { filename: 'moats.js' });
const M = ctx.MFG;
process.stdout.write(JSON.stringify({
  cliffTypes: M.cliffTypes,
  cliffs: M.cliffs,
  CLIFF_CONTEXT: M.CLIFF_CONTEXT,
  gates: M.gates,
  gatePaths: M.gatePaths,
  industries: M.industries,
  ladders: M.ladders,
  footholds: M.footholds,
  climbers: M.climbers,
}));
"""


def load_source() -> dict:
    if not (SRC_DIR / "knowhow.js").is_file() or not (SRC_DIR / "moats.js").is_file():
        raise FileNotFoundError(f"Source data not found in {SRC_DIR}")
    proc = subprocess.run(
        ["node", "-e", NODE_LOADER, str(SRC_DIR)],
        capture_output=True,
        text=True,
        check=True,
    )
    return json.loads(proc.stdout)


def round_num(val: float, digits: int = 4) -> float:
    r = round(val, digits)
    return 0.0 if r == 0 else r


def main() -> None:
    src = load_source()
    cliffs = src["cliffs"]
    cliff_types = src["cliffTypes"]
    cliff_context = src["CLIFF_CONTEXT"]
    gates = src["gates"]
    gate_paths = src["gatePaths"]
    industries_raw = src["industries"]
    ladders = src["ladders"]
    footholds = src["footholds"]
    climbers = src["climbers"]

    fh_by_id = {f["id"]: f for f in footholds}
    ind_by_id = {i["id"]: i for i in industries_raw}
    gate_by_id = {g["id"]: g for g in gates}

    # Compact industries with ladder summary
    industries = []
    for ind in industries_raw:
        rungs = ladders.get(ind["id"], [])
        if not rungs:
            raise ValueError(f"Missing ladder for industry {ind['id']}")
        f_vals = [float(r["f"]) for r in rungs]
        gm_vals = [float(r.get("gm", 0)) for r in rungs]
        bar_vals = [int(r.get("bar", 0)) for r in rungs]
        capex_vals = [float(r.get("capex", 0)) for r in rungs]
        yrs_vals = [float(r.get("yrs", 0)) for r in rungs]
        industries.append({
            "id": ind["id"],
            "n": ind["n"],
            "short": ind["short"],
            "rev": ind["rev"],
            "lo": ind.get("lo"),
            "hi": ind.get("hi"),
            "yr": ind["yr"],
            "gm": ind.get("gm"),
            "top5": ind.get("top5"),
            "certMoat": (ind.get("m") or {}).get("cert", 0),
            "metric": ind.get("metric"),
            "conf": ind.get("conf", "C"),
            "ladderSummary": {
                "rungCount": len(rungs),
                "avgF": round_num(sum(f_vals) / len(f_vals), 4),
                "maxF": round_num(max(f_vals), 4),
                "topGm": round_num(max(gm_vals), 1),
                "maxBar": max(bar_vals),
                "maxCapexM": round_num(max(capex_vals), 1),
                "maxYrs": round_num(max(yrs_vals), 1),
            },
        })

    # Enrich gatePaths with foothold context (industry, name, frontier pace f, gap, tam, capex, yrs)
    enriched_paths = []
    for p in gate_paths:
        fh = fh_by_id.get(p["fh"])
        if not fh:
            raise ValueError(f"gatePath {p['fh']} missing from footholds")
        ind = ind_by_id.get(fh["ind"])
        if not ind:
            raise ValueError(f"foothold {fh['id']} references unknown industry {fh['ind']}")
        for stage in p["stages"]:
            for gid in stage:
                if gid not in gate_by_id:
                    raise ValueError(f"gatePath {p['fh']} references unknown gate {gid}")
        enriched_paths.append({
            "fh": p["fh"],
            "name": fh["n"],
            "ind": fh["ind"],
            "indShort": ind["short"],
            "rung": fh["rung"],
            "frontierPace": float(fh["f"]),
            "gap": float(fh["gap"]) if fh.get("gap") is not None else None,
            "tamBn": float(fh["tam"]) if fh.get("tam") is not None else None,
            "capexM": float(fh["capex"]) if fh.get("capex") is not None else None,
            "yrsToCompete": float(fh["yrs"]) if fh.get("yrs") is not None else None,
            "stages": p["stages"],
            "note": p["note"],
        })

    # Pre-check patent cliff summary stats
    total_sales_bn = round_num(sum(float(c["sales"]) for c in cliffs), 2)
    by_type = {}
    for t_key, t_meta in cliff_types.items():
        subset = [c for c in cliffs if c["type"] == t_key]
        by_type[t_key] = {
            "label": t_meta["n"],
            "count": len(subset),
            "salesBn": round_num(sum(float(c["sales"]) for c in subset), 2),
            "uptake": t_meta["uptake"],
            "price": t_meta["price"],
            "indiaShare": t_meta["india"],
        }

    # Reference standalone gates not necessarily in gatePaths (e.g., g-tc, g-anda, g-pma, g-denovo)
    used_gate_ids = {gid for p in gate_paths for st in p["stages"] for gid in st}
    standalone_gate_ids = [g["id"] for g in gates if g["id"] not in used_gate_ids]

    payload = {
        "meta": {
            "title": "The Regulatory Certification Wall & Frontier Erosion Clock",
            "sources": [
                "ManufacturingAtlas knowhow.js (cliffs, cliffTypes, CLIFF_CONTEXT, gates, gatePaths)",
                "ManufacturingAtlas moats.js (industries, ladders, footholds, climbers)",
            ],
            "counts": {
                "gates": len(gates),
                "gatePaths": len(gate_paths),
                "cliffs": len(cliffs),
                "industries": len(industries),
                "footholds": len(footholds),
                "climbers": len(climbers),
            },
            "units": {
                "gateMo": "months [low, high]",
                "gateK": "direct certification cost in US$ thousands [low, high] (excl. product R&D)",
                "gateFee": "official filing fee in US$ (FY 2026 where available, else null)",
                "cliffSales": "US$ billions/year (salesYr)",
                "industryRev": "US$ billions/year (yr)",
                "frontierPace": "annual frontier improvement fraction (e.g. 0.05 = 5%/yr)",
            },
            "patentCliffSummary": {
                "totalSalesBn": total_sales_bn,
                "usYearMin": min(c["us"] for c in cliffs),
                "usYearMax": max(c["us"] for c in cliffs),
                "byType": by_type,
                "context": cliff_context,
            },
            "standaloneGateIds": standalone_gate_ids,
        },
        "cliffTypes": cliff_types,
        "cliffContext": cliff_context,
        "cliffs": cliffs,
        "gates": gates,
        "gatePaths": enriched_paths,
        "industries": industries,
    }

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    size_kb = OUT.stat().st_size / 1024
    print(
        f"Wrote {OUT.name} ({size_kb:.1f} KB): "
        f"{len(gates)} gates, {len(gate_paths)} gatePaths, "
        f"{len(cliffs)} cliffs (${total_sales_bn:.1f}B), {len(industries)} industries"
    )


if __name__ == "__main__":
    main()
