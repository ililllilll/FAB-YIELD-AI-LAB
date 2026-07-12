"""Prepare browser-friendly data for FAB YIELD AI LAB.

This script never overwrites the original Kaggle targets. It audits them and
creates separate, explicitly educational scenario targets using deterministic
rules and random seed 42.

Usage:
    python prepare_yield_lab_data.py \
      --csv Semiconductor_Manufacturing_Yield_Analytics_250k.csv \
      --out data_prepared
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd

SEED = 42

MATERIAL_WINDOWS = {
    "Silicon": {
        "temperature": 430.0,
        "pressure": 2200.0,
        "rf_power": 2100.0,
        "gas_flow": 250.0,
        "deposition": 4.8,
        "etch": 7.0,
    },
    "SOI": {
        "temperature": 500.0,
        "pressure": 2500.0,
        "rf_power": 2400.0,
        "gas_flow": 270.0,
        "deposition": 5.4,
        "etch": 6.2,
    },
    "Silicon Carbide": {
        "temperature": 750.0,
        "pressure": 3000.0,
        "rf_power": 3200.0,
        "gas_flow": 320.0,
        "deposition": 3.5,
        "etch": 9.5,
    },
    "Gallium Arsenide": {
        "temperature": 350.0,
        "pressure": 1800.0,
        "rf_power": 1600.0,
        "gas_flow": 220.0,
        "deposition": 6.0,
        "etch": 4.5,
    },
}

RAW_NUMERIC_FEATURES = [
    "Production_Line",
    "Process_Temperature_C",
    "Process_Pressure_Pa",
    "Process_Time_Min",
    "Deposition_Rate",
    "Etch_Rate",
    "Voltage_V",
    "Current_A",
    "RF_Power_W",
    "Gas_Flow_Rate",
    "Cleanroom_Temperature_C",
    "Cleanroom_Humidity",
    "Air_Particle_Count",
    "Wafer_Diameter_mm",
    "Layer_Count",
    "Wafer_Age_Days",
    "Equipment_Utilization",
    "Equipment_Age_Years",
    "Downtime_Minutes",
    "Month",
    "Quarter",
    "Remaining_Equipment_Life",
]


def _clipped_square(series: pd.Series, center: np.ndarray, scale: float, cap: float = 3.0) -> np.ndarray:
    return np.minimum(((series.to_numpy(float) - center) / scale) ** 2, cap)


def audit_original(df: pd.DataFrame) -> dict:
    timestamp = pd.to_datetime(df["Timestamp"], errors="coerce")
    calculated_yield = 100.0 * df["Functional_Dies"] / df["Total_Dies"]
    return {
        "rows": int(len(df)),
        "columns": int(df.shape[1]),
        "defect_type_missing_rows": int(df["Defect_Type"].isna().sum()),
        "defect_type_missing_rate": float(df["Defect_Type"].isna().mean()),
        "functional_gt_total_rows": int((df["Functional_Dies"] > df["Total_Dies"]).sum()),
        "functional_gt_total_rate": float((df["Functional_Dies"] > df["Total_Dies"]).mean()),
        "calculated_vs_original_yield_corr": float(np.corrcoef(calculated_yield, df["Yield_Percentage"])[0, 1]),
        "calculated_vs_original_yield_mae_pp": float(np.mean(np.abs(calculated_yield - df["Yield_Percentage"]))),
        "timestamp_month_match_rate": float((timestamp.dt.month == df["Month"]).mean()),
        "timestamp_quarter_match_rate": float((((timestamp.dt.month - 1) // 3 + 1) == df["Quarter"]).mean()),
        "timestamp_day_match_rate": float((timestamp.dt.day_name() == df["Day_of_Week"]).mean()),
        "pass_rate": float((df["Pass_Fail_Status"] == "Pass").mean()),
        "fail_rate": float((df["Pass_Fail_Status"] == "Fail").mean()),
    }


def build_scenario(df: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame]:
    unknown = sorted(set(df["Material_Type"].dropna()) - set(MATERIAL_WINDOWS))
    if unknown:
        raise ValueError(f"Unsupported Material_Type values: {unknown}")

    windows = pd.DataFrame([MATERIAL_WINDOWS[value] for value in df["Material_Type"]])

    penalties = pd.DataFrame(index=df.index)
    penalties["Recipe: temperature"] = 7.0 * _clipped_square(
        df["Process_Temperature_C"], windows["temperature"].to_numpy(), 230.0
    )
    penalties["Recipe: pressure"] = 5.0 * _clipped_square(
        df["Process_Pressure_Pa"], windows["pressure"].to_numpy(), 1500.0
    )
    penalties["Recipe: RF power"] = 5.0 * _clipped_square(
        df["RF_Power_W"], windows["rf_power"].to_numpy(), 1700.0
    )
    penalties["Recipe: gas flow"] = 4.0 * _clipped_square(
        df["Gas_Flow_Rate"], windows["gas_flow"].to_numpy(), 190.0
    )
    penalties["Recipe: deposition rate"] = 2.5 * _clipped_square(
        df["Deposition_Rate"], windows["deposition"].to_numpy(), 3.5
    )
    penalties["Recipe: etch rate"] = 2.5 * _clipped_square(
        df["Etch_Rate"], windows["etch"].to_numpy(), 5.0
    )
    penalties["Environment: particles"] = 7.0 * (df["Air_Particle_Count"].to_numpy(float) / 500.0) ** 1.4
    penalties["Environment: humidity"] = 3.0 * ((df["Cleanroom_Humidity"].to_numpy(float) - 45.0) / 15.0) ** 2
    penalties["Equipment: age"] = 3.0 * (df["Equipment_Age_Years"].to_numpy(float) / 20.0) ** 1.3
    penalties["Equipment: maintenance"] = df["Maintenance_Status"].map(
        {"Normal": 0.0, "Scheduled": 1.5, "Required": 4.0}
    ).to_numpy(float)
    penalties["Equipment: downtime"] = 1.5 * df["Downtime_Minutes"].to_numpy(float) / 1000.0
    penalties["Interaction: high RF + low pressure"] = (
        4.0
        * np.clip((df["RF_Power_W"].to_numpy(float) - 3500.0) / 1500.0, 0.0, 1.0)
        * np.clip((1800.0 - df["Process_Pressure_Pa"].to_numpy(float)) / 1700.0, 0.0, 1.0)
    )
    penalties["Interaction: high temperature + low gas"] = (
        3.0
        * np.clip((df["Process_Temperature_C"].to_numpy(float) - 650.0) / 250.0, 0.0, 1.0)
        * np.clip((180.0 - df["Gas_Flow_Rate"].to_numpy(float)) / 180.0, 0.0, 1.0)
    )
    penalties["Interaction: old equipment + maintenance required"] = (
        3.0
        * ((df["Equipment_Age_Years"] > 14.0) & (df["Maintenance_Status"] == "Required")).to_numpy(float)
    )

    rng = np.random.default_rng(SEED)
    scenario_yield = 98.0 - 0.48 * penalties.sum(axis=1).to_numpy(float) + rng.normal(0.0, 1.8, len(df))
    scenario_yield = np.clip(scenario_yield, 50.0, 99.5)

    dominant = penalties.idxmax(axis=1).astype(str)
    dominant_penalty = penalties.max(axis=1).to_numpy(float)
    dominant = dominant.where(dominant_penalty >= 1.2, "Normal variation")

    scenario = pd.DataFrame(
        {
            "Scenario_Yield_Percentage": scenario_yield.round(3),
            "Scenario_Low_Yield_Flag": (scenario_yield < 80.0).astype(np.int8),
            "Scenario_Dominant_Penalty": dominant,
            "Scenario_Total_Penalty": (0.48 * penalties.sum(axis=1)).round(4),
        },
        index=df.index,
    )
    return scenario, penalties


def build_model_matrix(df: pd.DataFrame) -> tuple[np.ndarray, list[str]]:
    numeric = df[RAW_NUMERIC_FEATURES].astype(np.float32).copy()

    # Parse category-like identifiers without using one-hot vectors with 1,000 columns.
    numeric["Fab_Number"] = df["Fab_ID"].str.extract(r"(\d+)")[0].astype(float).fillna(-1).astype(np.float32)
    numeric["Equipment_Number"] = df["Equipment_ID"].str.extract(r"(\d+)")[0].astype(float).fillna(-1).astype(np.float32)

    material = pd.get_dummies(df["Material_Type"], prefix="Material", dtype=np.float32)
    maintenance = pd.get_dummies(df["Maintenance_Status"], prefix="Maintenance", dtype=np.float32)
    day = pd.get_dummies(df["Day_of_Week"], prefix="Day", dtype=np.float32)

    timestamp = pd.to_datetime(df["Timestamp"], errors="coerce")
    cyclic = pd.DataFrame(
        {
            "Month_Sin": np.sin(2.0 * np.pi * df["Month"].to_numpy(float) / 12.0),
            "Month_Cos": np.cos(2.0 * np.pi * df["Month"].to_numpy(float) / 12.0),
            "Hour_Sin": np.sin(2.0 * np.pi * timestamp.dt.hour.fillna(0).to_numpy(float) / 24.0),
            "Hour_Cos": np.cos(2.0 * np.pi * timestamp.dt.hour.fillna(0).to_numpy(float) / 24.0),
        },
        index=df.index,
        dtype=np.float32,
    )

    matrix_df = pd.concat([numeric, material, maintenance, day, cyclic], axis=1)
    matrix = matrix_df.to_numpy(dtype=np.float32, copy=True)
    matrix = np.nan_to_num(matrix, nan=0.0, posinf=0.0, neginf=0.0)
    return matrix, matrix_df.columns.tolist()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--csv", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()

    if not args.csv.exists():
        raise FileNotFoundError(args.csv)
    args.out.mkdir(parents=True, exist_ok=True)

    df = pd.read_csv(args.csv)
    required = set(RAW_NUMERIC_FEATURES) | {
        "Material_Type", "Maintenance_Status", "Day_of_Week", "Timestamp",
        "Fab_ID", "Equipment_ID", "Functional_Dies", "Total_Dies",
        "Yield_Percentage", "Pass_Fail_Status", "Defect_Type"
    }
    missing = sorted(required - set(df.columns))
    if missing:
        raise ValueError(f"Missing required columns: {missing}")

    audit = audit_original(df)
    scenario, penalties = build_scenario(df)
    X, feature_names = build_model_matrix(df)

    timestamp = pd.to_datetime(df["Timestamp"], errors="coerce")
    time_year = timestamp.dt.year.fillna(0).to_numpy(np.int16)
    source_index = np.arange(len(df), dtype=np.int32)

    np.savez_compressed(
        args.out / "yield_lab_250k.npz",
        X=X,
        y_original_yield=df["Yield_Percentage"].to_numpy(np.float32),
        y_original_fail=(df["Pass_Fail_Status"] == "Fail").to_numpy(np.int8),
        y_scenario_yield=scenario["Scenario_Yield_Percentage"].to_numpy(np.float32),
        y_scenario_low=scenario["Scenario_Low_Yield_Flag"].to_numpy(np.int8),
        source_index=source_index,
        time_year=time_year,
    )

    cause_names = sorted(scenario["Scenario_Dominant_Penalty"].unique().tolist())
    cause_to_id = {name: idx for idx, name in enumerate(cause_names)}
    cause_id = scenario["Scenario_Dominant_Penalty"].map(cause_to_id).to_numpy(np.int16)
    np.savez_compressed(args.out / "yield_lab_causes.npz", cause_id=cause_id)

    with (args.out / "feature_names.json").open("w", encoding="utf-8") as handle:
        json.dump(feature_names, handle, ensure_ascii=False, indent=2)
    with (args.out / "cause_names.json").open("w", encoding="utf-8") as handle:
        json.dump(cause_names, handle, ensure_ascii=False, indent=2)

    scenario_summary = {
        "seed": SEED,
        "label_warning": "Educational synthetic scenario labels; not original fab measurements or real recipes.",
        "yield_mean": float(scenario["Scenario_Yield_Percentage"].mean()),
        "yield_std": float(scenario["Scenario_Yield_Percentage"].std()),
        "low_yield_threshold": 80.0,
        "low_yield_rate": float(scenario["Scenario_Low_Yield_Flag"].mean()),
        "cause_counts": scenario["Scenario_Dominant_Penalty"].value_counts().to_dict(),
        "time_split": {
            "train_years": sorted(int(v) for v in np.unique(time_year[time_year < 2025])),
            "test_years": sorted(int(v) for v in np.unique(time_year[time_year >= 2025])),
        },
        "material_windows": MATERIAL_WINDOWS,
        "formula": "clip(98 - 0.48 * sum(penalties) + Normal(0, 1.8), 50, 99.5)",
    }
    with (args.out / "dataset_summary.json").open("w", encoding="utf-8") as handle:
        json.dump({"original_audit": audit, "scenario": scenario_summary}, handle, ensure_ascii=False, indent=2)

    # Small human-readable preview for UI development and tests.
    preview_columns = [
        "Wafer_ID", "Batch_ID", "Fab_ID", "Production_Line", "Equipment_ID",
        "Material_Type", "Timestamp", "Process_Temperature_C", "Process_Pressure_Pa",
        "RF_Power_W", "Gas_Flow_Rate", "Air_Particle_Count", "Maintenance_Status",
        "Yield_Percentage", "Pass_Fail_Status"
    ]
    preview = pd.concat([df[preview_columns], scenario], axis=1).sample(2000, random_state=SEED)
    preview.to_csv(args.out / "yield_lab_preview_2000.csv", index=False)

    # Representative cases: one row close to the median scenario yield for each cause.
    representatives = []
    merged = pd.concat([df[preview_columns], scenario], axis=1)
    for cause, group in merged.groupby("Scenario_Dominant_Penalty", dropna=False):
        median = group["Scenario_Yield_Percentage"].median()
        idx = (group["Scenario_Yield_Percentage"] - median).abs().idxmin()
        row = merged.loc[idx].to_dict()
        row["source_index"] = int(idx)
        representatives.append(row)
    with (args.out / "representative_cases.json").open("w", encoding="utf-8") as handle:
        json.dump(representatives, handle, ensure_ascii=False, indent=2, default=str)

    # Ground-truth penalty summary for educational interpretation.
    penalty_summary = {
        column: {
            "mean": float(penalties[column].mean()),
            "p95": float(penalties[column].quantile(0.95)),
            "max": float(penalties[column].max()),
        }
        for column in penalties.columns
    }
    with (args.out / "scenario_ground_truth.json").open("w", encoding="utf-8") as handle:
        json.dump(penalty_summary, handle, ensure_ascii=False, indent=2)

    print(f"Prepared {len(df):,} rows and {X.shape[1]} model features in {args.out}")
    for path in sorted(args.out.iterdir()):
        print(f"- {path.name}: {path.stat().st_size / 1048576:.2f} MiB")


if __name__ == "__main__":
    main()
