#!/usr/bin/env python3
"""Static and data integrity checks for the GitHub Pages package."""
from __future__ import annotations

import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

import numpy as np


ROOT = Path(__file__).resolve().parents[1]
MAX_BYTES = 100 * 1024 * 1024

REQUIRED = [
    "index.html", ".nojekyll", "README.md", "DATA_METHOD.md", "DATA_AUDIT.md",
    "SCENARIO_METHOD.md", "TEST_RESULTS.md", "GITHUB_UPLOAD_GUIDE.md",
    "assets/app.js", "assets/styles.css", "assets/charts.js", "assets/knowledge.js", "assets/report.js",
    "workers/yield-worker.mjs", "python/yield_lab.py", "python/prepare_yield_lab_data.py",
    "data/yield_lab_250k.npz", "data/yield_lab_causes.npz", "data/feature_names.json",
    "data/cause_names.json", "data/dataset_summary.json", "data/scenario_ground_truth.json",
    "data/representative_cases.json", "data/yield_lab_preview_2000.csv",
    "data/data_provenance.json", "data/partial_audit_summary.json",
]


class IdParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = []

    def handle_starttag(self, _tag, attrs):
        for key, value in attrs:
            if key == "id":
                self.ids.append(value)


def fail(message: str, errors: list[str]) -> None:
    errors.append(message)
    print(f"FAIL  {message}")


def ok(message: str) -> None:
    print(f"OK    {message}")


def main() -> int:
    errors: list[str] = []
    for relative in REQUIRED:
        if not (ROOT / relative).is_file():
            fail(f"missing required file: {relative}", errors)
    if errors:
        return 1
    ok(f"required package files: {len(REQUIRED)}")

    oversized = [(path.relative_to(ROOT), path.stat().st_size) for path in ROOT.rglob("*") if path.is_file() and path.stat().st_size >= MAX_BYTES]
    if oversized:
        for path, size in oversized:
            fail(f"file >=100 MiB: {path} ({size})", errors)
    else:
        largest = max((path for path in ROOT.rglob("*") if path.is_file()), key=lambda path: path.stat().st_size)
        ok(f"all individual files <100 MiB; largest={largest.relative_to(ROOT)} {largest.stat().st_size / 1048576:.2f} MiB")

    index = (ROOT / "index.html").read_text(encoding="utf-8")
    app = (ROOT / "assets/app.js").read_text(encoding="utf-8")
    worker = (ROOT / "workers/yield-worker.mjs").read_text(encoding="utf-8")
    parser = IdParser()
    parser.feed(index)
    duplicates = sorted({value for value in parser.ids if parser.ids.count(value) > 1})
    if duplicates:
        fail(f"duplicate HTML ids: {duplicates}", errors)
    else:
        ok(f"unique HTML ids: {len(parser.ids)}")

    referenced_ids = set(re.findall(r'\$\("([A-Za-z0-9_-]+)"\)', app))
    missing_ids = sorted(referenced_ids - set(parser.ids))
    if missing_ids:
        fail(f"app.js references missing ids: {missing_ids}", errors)
    else:
        ok(f"app.js DOM references resolved: {len(referenced_ids)}")

    forbidden = "import" + "Scripts"
    if forbidden in worker:
        fail("classic worker loader found in worker source", errors)
    else:
        ok("worker contains no classic loader")
    if 'new Worker(workerUrl, { type: "module"' not in app:
        fail("ES module Worker construction not found", errors)
    else:
        ok("ES module Worker construction found")
    if "document.baseURI" not in app or "new URL(path, baseUrl)" not in worker:
        fail("subpath-safe URL handling missing", errors)
    else:
        ok("document.baseURI and Worker base URL handling found")

    with np.load(ROOT / "data/yield_lab_250k.npz", allow_pickle=False) as data:
        expected = {
            "X", "y_original_yield", "y_original_fail", "y_scenario_yield",
            "y_scenario_low", "source_index", "time_year",
        }
        if set(data.files) != expected:
            fail(f"unexpected main NPZ keys: {data.files}", errors)
        if data["X"].shape != (250_000, 42):
            fail(f"unexpected X shape: {data['X'].shape}", errors)
        else:
            ok("main NPZ shape 250,000 x 42")
        if np.array_equal(data["y_original_yield"], data["y_scenario_yield"]):
            fail("original and scenario regression targets are identical", errors)
        else:
            ok("original and scenario targets are stored separately")
        years = set(np.unique(data["time_year"]).tolist())
        if years != {2023, 2024, 2025}:
            fail(f"unexpected years: {years}", errors)
        else:
            ok("time split years 2023, 2024, 2025")

    with np.load(ROOT / "data/yield_lab_causes.npz", allow_pickle=False) as causes:
        if causes["cause_id"].shape != (250_000,):
            fail(f"unexpected cause shape: {causes['cause_id'].shape}", errors)
        else:
            ok("cause labels cover 250,000 rows")

    feature_names = json.loads((ROOT / "data/feature_names.json").read_text(encoding="utf-8"))
    banned = {
        "Wafer_ID", "Batch_ID", "Inspection_Score", "Surface_Roughness_nm",
        "Thickness_Uniformity", "Defect_Count", "Defect_Density", "Defect_Type",
        "Defect_Severity", "Critical_Defect_Flag", "Yield_Percentage", "Pass_Fail_Status",
        "Functional_Dies", "Total_Dies", "Process_Efficiency_Score", "Quality_Risk_Score",
        "Production_Cost_USD",
    }
    leaked = sorted(banned & set(feature_names))
    if leaked:
        fail(f"banned/leakage features in model matrix: {leaked}", errors)
    else:
        ok(f"42 feature names exclude identifiers, post-inspection outputs, and targets")

    summary = json.loads((ROOT / "data/dataset_summary.json").read_text(encoding="utf-8"))
    audit = summary["original_audit"]
    checks = {
        "rows": audit["rows"] == 250_000,
        "columns": audit["columns"] == 45,
        "missing": audit["defect_type_missing_rows"] == 41_237,
        "functional_gt_total": audit["functional_gt_total_rows"] == 74_485,
    }
    if not all(checks.values()):
        fail(f"audit summary mismatch: {checks}", errors)
    else:
        ok("audit summary key counts match handoff")

    if errors:
        print(f"\n{len(errors)} validation error(s)")
        return 1
    print("\nAll static and data integrity checks passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
