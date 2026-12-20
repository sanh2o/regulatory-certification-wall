#!/usr/bin/env python3
"""Domain & hygiene QA invariants for regulatory-certification-wall."""
from __future__ import annotations

import json
import math
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_PATH = ROOT / "web" / "data" / "cert_wall.json"
SRC_DIR = Path.home() / "projects" / "ManufacturingAtlas" / "main" / "web" / "data"

NODE_COUNT_LOADER = r"""
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const dir = process.argv[1];
const ctx = { MFG: {} };
vm.runInNewContext(fs.readFileSync(path.join(dir, 'knowhow.js'), 'utf8'), ctx);
vm.runInNewContext(fs.readFileSync(path.join(dir, 'moats.js'), 'utf8'), ctx);
const M = ctx.MFG;
process.stdout.write(JSON.stringify({
  gates: M.gates.length,
  gatePaths: M.gatePaths.length,
  cliffs: M.cliffs.length,
  industries: M.industries.length,
  footholds: M.footholds.length,
  climbers: M.climbers.length,
}));
"""

FORBIDDEN_HOME = "/home/" + "dev/"
FORBIDDEN_WORDS = (
    "frontdoor",
    "queue.json",
    "github_staging",
    "verify_study",
    "study_kit",
    "APPROVALS.md",
    "HANDOFF.md",
)
EXTERNAL_CDN_RE = re.compile(
    r"(fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)",
    re.IGNORECASE,
)
TEXT_EXTS = {".py", ".js", ".mjs", ".html", ".css", ".md", ".json", ".csv", ".sh", ".yml", ".yaml", ".txt"}


def main() -> None:
    d = json.loads(DATA_PATH.read_text(encoding="utf-8"))

    # 1. Exact counts match live ManufacturingAtlas JS sources
    proc = subprocess.run(
        ["node", "-e", NODE_COUNT_LOADER, str(SRC_DIR)],
        capture_output=True,
        text=True,
        check=True,
    )
    src_counts = json.loads(proc.stdout)

    for key in ("gates", "gatePaths", "cliffs", "industries"):
        assert len(d[key]) > 0, f"{key} must be non-empty"
        assert len(d[key]) == src_counts[key], f"{key}: {len(d[key])} != source {src_counts[key]}"
        assert d["meta"]["counts"][key] == src_counts[key], f"meta.counts.{key} mismatch"

    # 2. Structural & numeric sanity
    gate_ids = {g["id"] for g in d["gates"]}
    for g in d["gates"]:
        assert g["mo"][0] > 0 and g["mo"][1] >= g["mo"][0], f"bad mo in {g['id']}"
        assert g["k"][0] >= 0 and g["k"][1] >= g["k"][0], f"bad k in {g['id']}"
        if g.get("fee") is not None:
            assert g["fee"] > 0 and math.isfinite(g["fee"]), f"bad fee in {g['id']}"

    for p in d["gatePaths"]:
        assert len(p["stages"]) > 0, f"empty stages in {p['fh']}"
        assert math.isfinite(p["frontierPace"]) and p["frontierPace"] >= 0
        for st in p["stages"]:
            assert len(st) > 0
            for gid in st:
                assert gid in gate_ids, f"unknown gate {gid} in {p['fh']}"

    for c in d["cliffs"]:
        assert c["sales"] > 0 and math.isfinite(c["sales"]), f"bad sales in {c['id']}"
        assert 2020 <= c["us"] <= 2045, f"unexpected US expiry year in {c['id']}"

    for ind in d["industries"]:
        ls = ind["ladderSummary"]
        assert ls["rungCount"] >= 5
        assert math.isfinite(ls["avgF"]) and math.isfinite(ls["maxF"]) and ls["maxF"] >= ls["avgF"]

    # 3. Hygiene scan: no hardcoded home path, no forbidden internal words, no escaped $, no CDN links
    for p in ROOT.rglob("*"):
        if not p.is_file() or p.suffix.lower() not in TEXT_EXTS:
            continue
        if any(part in {".git", "__pycache__"} for part in p.parts):
            continue
        txt = p.read_text(encoding="utf-8", errors="ignore")
        rel = p.relative_to(ROOT)
        assert FORBIDDEN_HOME not in txt, f"Hardcoded home path in {rel}"
        # Skip self-list of forbidden tokens and scaffolded stage.sh default path
        if p.resolve() != Path(__file__).resolve():
            low = txt.lower()
            for word in FORBIDDEN_WORDS:
                if word == "github_staging" and rel.as_posix() == "scripts/stage.sh":
                    continue
                assert word.lower() not in low, f"Forbidden internal word '{word}' in {rel}"
        if p.suffix.lower() == ".html":
            assert "\\$" not in txt, f"Escaped dollar in {rel}"
            assert not EXTERNAL_CDN_RE.search(txt), f"External CDN link in {rel}"

    print(
        f"OK: {len(d['gates'])} gates, {len(d['gatePaths'])} gatePaths, "
        f"{len(d['cliffs'])} cliffs, {len(d['industries'])} industries verified; zero leaks/CDNs"
    )


if __name__ == "__main__":
    main()
