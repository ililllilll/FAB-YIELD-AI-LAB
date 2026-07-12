#!/usr/bin/env python3
"""Run the same Python engine used in Pyodide for a local smoke test."""
from __future__ import annotations

import argparse
import json
import sys
import tempfile
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "python"))
import yield_lab  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--mode", choices=["original", "scenario"], default="scenario")
    parser.add_argument("--model", choices=["extra_trees", "random_forest"], default="extra_trees")
    parser.add_argument("--preset", choices=["quick", "standard", "advanced"], default="quick")
    parser.add_argument("--split", choices=["time", "random"], default="time")
    args = parser.parse_args()

    config = {
        "target_mode": args.mode,
        "model": args.model,
        "preset": args.preset,
        "split": args.split,
        "seed": 42,
    }
    result = json.loads(
        yield_lab.train_model(
            str(ROOT / "data/yield_lab_250k.npz"),
            str(ROOT / "data/yield_lab_causes.npz"),
            str(ROOT / "data/feature_names.json"),
            str(ROOT / "data/cause_names.json"),
            json.dumps(config),
        )
    )
    case = result["representative_cases"][0]["source_index"]
    explanation = json.loads(yield_lab.explain_case(case))
    with tempfile.TemporaryDirectory() as directory:
        csv_path = Path(directory) / "predictions.csv"
        csv_size = yield_lab.export_predictions_csv(str(csv_path))
        csv_header = csv_path.read_text(encoding="utf-8-sig").splitlines()[0]

    output = {
        "config": result["config"],
        "regression": result["regression"],
        "classification": result["classification"],
        "verdict": result["verdict"],
        "representative_cases": len(result["representative_cases"]),
        "explanation_features": len(explanation["contributions"]),
        "csv_size_bytes": csv_size,
        "csv_header": csv_header,
    }
    print(json.dumps(output, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

