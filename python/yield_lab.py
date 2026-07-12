"""Browser-side model engine for FAB YIELD AI LAB.

The module is loaded inside a Pyodide ES module Worker. It keeps original and
educational scenario targets separate, uses only pre-outcome features, and
returns JSON-safe summaries to the UI. No data leaves the browser.
"""
from __future__ import annotations

import csv
import io
import json
import platform
import time
from pathlib import Path

import numpy as np
from sklearn import __version__ as sklearn_version
from sklearn.ensemble import (
    ExtraTreesClassifier,
    ExtraTreesRegressor,
    RandomForestClassifier,
    RandomForestRegressor,
)
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    confusion_matrix,
    f1_score,
    mean_absolute_error,
    mean_squared_error,
    precision_score,
    r2_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split


SEED = 42

PRESETS = {
    "quick": {
        "train_limit": 20_000,
        "test_limit": 20_000,
        "n_estimators": 36,
        "max_depth": 16,
        "min_samples_leaf": 3,
    },
    "standard": {
        "train_limit": 35_000,
        "test_limit": 25_000,
        "n_estimators": 40,
        "max_depth": 14,
        "min_samples_leaf": 4,
    },
    "advanced": {
        "train_limit": 50_000,
        "test_limit": 30_000,
        "n_estimators": 48,
        "max_depth": 16,
        "min_samples_leaf": 4,
    },
}

CONTROLLABLE = {
    "temperature": ("Process_Temperature_C", 300.0, 900.0),
    "pressure": ("Process_Pressure_Pa", 100.0, 5000.0),
    "rf_power": ("RF_Power_W", 100.0, 5000.0),
    "gas_flow": ("Gas_Flow_Rate", 10.0, 500.0),
    "deposition": ("Deposition_Rate", 0.1, 10.0),
    "etch": ("Etch_Rate", 0.1, 15.0),
    "humidity": ("Cleanroom_Humidity", 30.0, 60.0),
    "particles": ("Air_Particle_Count", 0.0, 500.0),
}

_DATA = None
_MODELS = {}
_CONFIG = None
_RESULT = None
_FEATURE_NAMES = []
_CAUSE_NAMES = []
_TRAIN_MEDIANS = None
_TEST_ROWS = None
_TEST_PRED_YIELD = None
_TEST_PROB_LOW = None
_LAST_EXPORT = None


def _emit(stage: str, progress: float, detail: str) -> None:
    try:
        reportProgress(stage, float(progress), detail)
    except NameError:
        pass


def _float(value, digits: int = 6):
    if value is None:
        return None
    number = float(value)
    if not np.isfinite(number):
        return None
    return round(number, digits)


def _json(payload) -> str:
    return json.dumps(payload, ensure_ascii=False, separators=(",", ":"))


def runtime_versions() -> str:
    payload = {
        "python": platform.python_version(),
        "numpy": np.__version__,
        "scikit_learn": sklearn_version,
    }
    try:
        import pyodide

        payload["pyodide"] = pyodide.__version__
    except Exception:
        payload["pyodide"] = "local-reference"
    return _json(payload)


def _read_json(path: str):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def _load_data(data_path: str, cause_path: str, feature_path: str, cause_name_path: str):
    global _DATA, _FEATURE_NAMES, _CAUSE_NAMES
    if _DATA is not None:
        return

    _emit("data-decode", 0.34, "25만 행 NPZ 배열을 메모리에 해제합니다.")
    with np.load(data_path, allow_pickle=False) as source:
        _DATA = {name: source[name].copy() for name in source.files}
    with np.load(cause_path, allow_pickle=False) as source:
        _DATA["cause_id"] = source["cause_id"].copy()
    _FEATURE_NAMES = _read_json(feature_path)
    _CAUSE_NAMES = _read_json(cause_name_path)
    if _DATA["X"].shape != (250_000, 42):
        raise ValueError(f"예상하지 못한 모델 행렬 크기: {_DATA['X'].shape}")
    if len(_FEATURE_NAMES) != _DATA["X"].shape[1]:
        raise ValueError("feature_names와 모델 행렬 열 수가 일치하지 않습니다.")


def _sample(indices: np.ndarray, limit: int | None, seed_offset: int) -> np.ndarray:
    indices = np.asarray(indices, dtype=np.int64)
    if limit is None or len(indices) <= limit:
        return indices
    rng = np.random.default_rng(SEED + seed_offset)
    return np.sort(rng.choice(indices, size=int(limit), replace=False))


def _split_rows(split: str, y_class: np.ndarray):
    all_rows = np.arange(len(y_class), dtype=np.int64)
    if split == "random":
        train_rows, test_rows = train_test_split(
            all_rows,
            test_size=0.33,
            random_state=SEED,
            shuffle=True,
            stratify=y_class,
        )
        return np.sort(train_rows), np.sort(test_rows)
    years = _DATA["time_year"]
    train_rows = np.where((years == 2023) | (years == 2024))[0]
    test_rows = np.where(years == 2025)[0]
    if not len(train_rows) or not len(test_rows):
        raise ValueError("2023~2024 학습 / 2025 테스트 시간 분할을 만들 수 없습니다.")
    return train_rows, test_rows


def _model_classes(model_name: str):
    if model_name == "random_forest":
        return RandomForestRegressor, RandomForestClassifier, "Random Forest"
    return ExtraTreesRegressor, ExtraTreesClassifier, "Extra Trees"


def _build_models(model_name: str, preset: dict):
    reg_cls, clf_cls, display = _model_classes(model_name)
    common = {
        "n_estimators": preset["n_estimators"],
        "max_depth": preset["max_depth"],
        "min_samples_leaf": preset["min_samples_leaf"],
        "random_state": SEED,
        "n_jobs": 1,
    }
    reg = reg_cls(max_features=1.0, **common)
    classifier_extra = {"class_weight": "balanced"}
    if model_name == "random_forest":
        classifier_extra["class_weight"] = "balanced_subsample"
        classifier_extra["max_features"] = "sqrt"
    else:
        classifier_extra["max_features"] = 1.0
    clf = clf_cls(**common, **classifier_extra)
    return reg, clf, display


def _classification_metrics(actual, probability, train_labels):
    predicted = (probability >= 0.5).astype(np.int8)
    matrix = confusion_matrix(actual, predicted, labels=[0, 1])
    positive_rate = float(np.mean(actual))
    train_positive_rate = float(np.mean(train_labels))
    majority = 1 if train_positive_rate >= 0.5 else 0
    baseline_predicted = np.full_like(actual, majority)
    return {
        "accuracy": _float(accuracy_score(actual, predicted)),
        "roc_auc": _float(roc_auc_score(actual, probability)),
        "pr_auc": _float(average_precision_score(actual, probability)),
        "recall": _float(recall_score(actual, predicted, zero_division=0)),
        "precision": _float(precision_score(actual, predicted, zero_division=0)),
        "f1": _float(f1_score(actual, predicted, zero_division=0)),
        "confusion_matrix": matrix.astype(int).tolist(),
        "positive_rate": _float(positive_rate),
        "baseline": {
            "accuracy": _float(accuracy_score(actual, baseline_predicted)),
            "roc_auc": 0.5,
            "pr_auc": _float(positive_rate),
            "majority_class": int(majority),
            "majority_source": "training_labels_only",
            "train_positive_rate": _float(train_positive_rate),
        },
    }


def _importance(reg, clf):
    reg_imp = np.asarray(reg.feature_importances_, dtype=float)
    clf_imp = np.asarray(clf.feature_importances_, dtype=float)
    combined = (reg_imp / max(reg_imp.sum(), 1e-12) + clf_imp / max(clf_imp.sum(), 1e-12)) / 2.0
    order = np.argsort(combined)[::-1]
    rows = []
    for idx in order[:18]:
        rows.append(
            {
                "feature": _FEATURE_NAMES[int(idx)],
                "combined": _float(combined[idx], 8),
                "regression": _float(reg_imp[idx], 8),
                "classification": _float(clf_imp[idx], 8),
            }
        )
    return rows


def _summary(values: np.ndarray):
    if not len(values):
        return {"count": 0, "mean": None, "q25": None, "median": None, "q75": None}
    return {
        "count": int(len(values)),
        "mean": _float(np.mean(values)),
        "q25": _float(np.quantile(values, 0.25)),
        "median": _float(np.quantile(values, 0.5)),
        "q75": _float(np.quantile(values, 0.75)),
    }


def _distribution_comparison(X_test, actual_low, importance_rows):
    result = []
    for item in importance_rows:
        feature = item["feature"]
        if feature.startswith(("Material_", "Maintenance_", "Day_")):
            continue
        idx = _FEATURE_NAMES.index(feature)
        result.append(
            {
                "feature": feature,
                "normal": _summary(X_test[actual_low == 0, idx]),
                "low_yield": _summary(X_test[actual_low == 1, idx]),
            }
        )
        if len(result) == 6:
            break
    return result


def _group_rows(labels, actual_yield, actual_low, minimum_count: int, limit: int = 8):
    rows = []
    labels = np.asarray(labels)
    for label in np.unique(labels):
        mask = labels == label
        count = int(mask.sum())
        if count < minimum_count:
            continue
        rows.append(
            {
                "group": str(label),
                "count": count,
                "mean_yield": _float(np.mean(actual_yield[mask])),
                "low_yield_rate": _float(np.mean(actual_low[mask])),
            }
        )
    rows.sort(key=lambda row: (-row["low_yield_rate"], row["mean_yield"]))
    return rows[:limit]


def _material_labels(X_test):
    columns = [i for i, name in enumerate(_FEATURE_NAMES) if name.startswith("Material_")]
    names = [_FEATURE_NAMES[i].replace("Material_", "") for i in columns]
    choice = np.argmax(X_test[:, columns], axis=1)
    return np.asarray([names[int(i)] for i in choice])


def _commonality(X_test, actual_yield, actual_low):
    minimum = max(8, int(len(X_test) * 0.0002))
    return {
        "fab": _group_rows(X_test[:, _FEATURE_NAMES.index("Fab_Number")].astype(int), actual_yield, actual_low, minimum),
        "line": _group_rows(X_test[:, _FEATURE_NAMES.index("Production_Line")].astype(int), actual_yield, actual_low, minimum),
        "equipment": _group_rows(X_test[:, _FEATURE_NAMES.index("Equipment_Number")].astype(int), actual_yield, actual_low, minimum),
        "material": _group_rows(_material_labels(X_test), actual_yield, actual_low, minimum),
    }


def _monthly_rates(X_test, actual_low):
    month = X_test[:, _FEATURE_NAMES.index("Month")].astype(int)
    rows = []
    for value in range(1, 13):
        mask = month == value
        rows.append(
            {
                "month": value,
                "count": int(mask.sum()),
                "low_yield_rate": _float(np.mean(actual_low[mask])) if mask.any() else None,
            }
        )
    return rows


def _pareto(test_rows, actual_low, mode):
    if mode != "scenario":
        return []
    ids = _DATA["cause_id"][test_rows]
    rows = []
    total = max(int(actual_low.sum()), 1)
    for idx, name in enumerate(_CAUSE_NAMES):
        count = int(((ids == idx) & (actual_low == 1)).sum())
        if count:
            rows.append({"cause": name, "count": count, "share": _float(count / total)})
    rows.sort(key=lambda row: row["count"], reverse=True)
    cumulative = 0.0
    for row in rows:
        cumulative += row["share"]
        row["cumulative_share"] = _float(cumulative)
    return rows


def _row_position(source_index: int) -> int:
    source_index = int(source_index)
    source = _DATA["source_index"]
    if 0 <= source_index < len(source) and int(source[source_index]) == source_index:
        return source_index
    matches = np.where(source == source_index)[0]
    if not len(matches):
        raise ValueError(f"원본 행 {source_index}을 찾을 수 없습니다.")
    return int(matches[0])


def _material_for_row(row):
    columns = [i for i, name in enumerate(_FEATURE_NAMES) if name.startswith("Material_")]
    idx = columns[int(np.argmax(row[columns]))]
    return _FEATURE_NAMES[idx].replace("Material_", "")


def _maintenance_for_row(row):
    names = ["Maintenance_Normal", "Maintenance_Required", "Maintenance_Scheduled"]
    values = [row[_FEATURE_NAMES.index(name)] for name in names]
    return names[int(np.argmax(values))].replace("Maintenance_", "")


def _controllable_values(row):
    result = {}
    for key, (feature, _low, _high) in CONTROLLABLE.items():
        result[key] = _float(row[_FEATURE_NAMES.index(feature)], 4)
    result["maintenance"] = _maintenance_for_row(row)
    return result


def _case_payload(position: int):
    row = _DATA["X"][position]
    reg = _MODELS["regression"]
    clf = _MODELS["classification"]
    pred_yield = float(reg.predict(row.reshape(1, -1))[0])
    probability = float(clf.predict_proba(row.reshape(1, -1))[0, 1])
    source_index = int(_DATA["source_index"][position])
    mode = _CONFIG["target_mode"]
    y_yield = _DATA["y_scenario_yield"] if mode == "scenario" else _DATA["y_original_yield"]
    y_low = _DATA["y_scenario_low"] if mode == "scenario" else _DATA["y_original_fail"]
    payload = {
        "source_index": source_index,
        "label": f"원본 행 {source_index:,} · 예측 {pred_yield:.2f}%",
        "actual_yield": _float(y_yield[position]),
        "actual_low_flag": int(y_low[position]),
        "predicted_yield": _float(pred_yield),
        "predicted_low_probability": _float(probability),
        "fab": int(row[_FEATURE_NAMES.index("Fab_Number")]),
        "line": int(row[_FEATURE_NAMES.index("Production_Line")]),
        "equipment": int(row[_FEATURE_NAMES.index("Equipment_Number")]),
        "material": _material_for_row(row),
        "year": int(_DATA["time_year"][position]),
        "values": _controllable_values(row),
    }
    if mode == "scenario":
        cause_id = int(_DATA["cause_id"][position])
        payload["scenario_dominant_penalty"] = _CAUSE_NAMES[cause_id]
    return payload


def _representative_cases(test_rows, predicted_yield):
    order = np.argsort(predicted_yield)
    candidate_positions = []
    for idx in [0, 1, 2, 3, len(order) // 4, len(order) // 2, 3 * len(order) // 4, -4, -3, -2, -1]:
        candidate_positions.append(int(test_rows[order[idx]]))
    if _CONFIG["target_mode"] == "scenario":
        cause_ids = _DATA["cause_id"][test_rows]
        for cause in np.unique(cause_ids):
            hits = np.where(cause_ids == cause)[0]
            if len(hits):
                candidate_positions.append(int(test_rows[hits[len(hits) // 2]]))
    seen = set()
    result = []
    for position in candidate_positions:
        source = int(_DATA["source_index"][position])
        if source in seen:
            continue
        seen.add(source)
        result.append(_case_payload(position))
        if len(result) == 14:
            break
    return result


def _verdict(mode, regression, classification):
    if mode == "original":
        weak = regression["r2"] is None or regression["r2"] < 0.02
        weak = weak and classification["roc_auc"] is not None and classification["roc_auc"] < 0.55
        if weak:
            return {
                "status": "no-signal",
                "title": "공정 이전 변수에서 신뢰할 학습 신호를 찾지 못했습니다.",
                "detail": "모델이 기준선을 의미 있게 넘지 못했습니다. 이것은 모델 실패를 숨길 일이 아니라, 타깃 정의와 데이터 생성 과정을 먼저 검증해야 한다는 결과입니다.",
            }
        return {
            "status": "review",
            "title": "예상보다 높은 원본 성능이 감지됐습니다.",
            "detail": "누수 변수, 분할, 표본 우연, 중복 식별자를 다시 점검하세요. 높은 수치만으로 유효한 수율 모델이라고 결론 내릴 수 없습니다.",
        }
    return {
        "status": "educational",
        "title": "교육용 규칙 신호를 모델이 학습했습니다.",
        "detail": "이 성능은 의도적으로 만든 가상 recipe window와 penalty를 재현한 결과입니다. 실제 fab 수율이나 검증된 recipe 성능이 아닙니다.",
    }


def train_model(data_path: str, cause_path: str, feature_path: str, cause_name_path: str, config_json: str) -> str:
    global _MODELS, _CONFIG, _RESULT, _TRAIN_MEDIANS, _TEST_ROWS
    global _TEST_PRED_YIELD, _TEST_PROB_LOW, _LAST_EXPORT

    started = time.perf_counter()
    config = json.loads(config_json)
    mode = str(config.get("target_mode", "scenario"))
    model_name = str(config.get("model", "extra_trees"))
    preset_name = str(config.get("preset", "quick"))
    split = str(config.get("split", "time"))
    if mode not in {"original", "scenario"}:
        raise ValueError("지원하지 않는 타깃 모드입니다.")
    if preset_name not in PRESETS:
        raise ValueError("지원하지 않는 학습 모드입니다.")
    if split not in {"time", "random"}:
        raise ValueError("지원하지 않는 데이터 분할입니다.")

    _load_data(data_path, cause_path, feature_path, cause_name_path)
    preset = PRESETS[preset_name]
    X = _DATA["X"]
    y_yield = _DATA["y_scenario_yield"] if mode == "scenario" else _DATA["y_original_yield"]
    y_class = _DATA["y_scenario_low"] if mode == "scenario" else _DATA["y_original_fail"]

    _emit("split", 0.43, "고정 seed로 학습·테스트 행을 확정합니다.")
    train_pool, test_pool = _split_rows(split, y_class)
    train_rows = _sample(train_pool, preset["train_limit"], 11)
    test_rows = _sample(test_pool, preset["test_limit"], 29)
    X_train = X[train_rows]
    X_test = X[test_rows]
    y_train = y_yield[train_rows]
    y_test = y_yield[test_rows]
    c_train = y_class[train_rows]
    c_test = y_class[test_rows]

    regression, classifier, display = _build_models(model_name, preset)
    _emit("regression", 0.51, f"{display} 회귀 모델을 {len(train_rows):,}행으로 학습합니다.")
    regression.fit(X_train, y_train)
    pred_yield = regression.predict(X_test)
    baseline_value = float(np.mean(y_train))
    baseline_pred = np.full_like(y_test, baseline_value, dtype=float)
    regression_metrics = {
        "baseline_value": _float(baseline_value),
        "baseline_mae": _float(mean_absolute_error(y_test, baseline_pred)),
        "model_mae": _float(mean_absolute_error(y_test, pred_yield)),
        "rmse": _float(np.sqrt(mean_squared_error(y_test, pred_yield))),
        "r2": _float(r2_score(y_test, pred_yield)),
    }

    _emit("classification", 0.70, f"{display} 분류 모델과 불균형 지표를 계산합니다.")
    classifier.fit(X_train, c_train)
    probability = classifier.predict_proba(X_test)[:, 1]
    classification_metrics = _classification_metrics(c_test, probability, c_train)

    _MODELS = {"regression": regression, "classification": classifier}
    _CONFIG = {
        "target_mode": mode,
        "model": model_name,
        "model_display": display,
        "preset": preset_name,
        "split": split,
        "seed": SEED,
    }
    _TRAIN_MEDIANS = np.median(X_train, axis=0)
    _TEST_ROWS = test_rows
    _TEST_PRED_YIELD = pred_yield
    _TEST_PROB_LOW = probability

    _emit("interpretation", 0.83, "중요도, 분포, 공통성, Pareto 후보를 정리합니다.")
    importance = _importance(regression, classifier)
    commonality = _commonality(X_test, y_test, c_test)
    cases = _representative_cases(test_rows, pred_yield)
    result = {
        "schema_version": "1.2.0",
        "config": {
            **_CONFIG,
            "train_rows": int(len(train_rows)),
            "test_rows": int(len(test_rows)),
            "train_pool_rows": int(len(train_pool)),
            "test_pool_rows": int(len(test_pool)),
            "n_estimators": int(preset["n_estimators"]),
            "max_depth": preset["max_depth"],
            "min_samples_leaf": int(preset["min_samples_leaf"]),
            "feature_count": int(X.shape[1]),
            "feature_policy": "pre-outcome-only",
        },
        "targets": {
            "regression": "Scenario_Yield_Percentage" if mode == "scenario" else "Yield_Percentage",
            "classification": "Scenario_Low_Yield_Flag" if mode == "scenario" else "Pass_Fail_Status == Fail",
        },
        "regression": regression_metrics,
        "classification": classification_metrics,
        "verdict": _verdict(mode, regression_metrics, classification_metrics),
        "feature_importance": importance,
        "distribution_comparison": _distribution_comparison(X_test, c_test, importance),
        "commonality": commonality,
        "monthly_low_yield": _monthly_rates(X_test, c_test),
        "cause_pareto": _pareto(test_rows, c_test, mode),
        "representative_cases": cases,
        "limitations": [
            "Feature importance and group differences are association-based inspection candidates, not confirmed causes.",
            "The browser matrix excludes post-inspection results and direct Wafer_ID/Batch_ID identifiers.",
            "Batch commonality in the UI uses the separate 2,000-row human-readable preview and is labeled as a sample check.",
        ] + ([
            "Scenario targets are deterministic educational labels, and Scenario_Dominant_Penalty is a generator term rather than a confirmed excursion cause."
        ] if mode == "scenario" else []),
        "elapsed_seconds": _float(time.perf_counter() - started, 3),
        "runtime": json.loads(runtime_versions()),
    }
    _RESULT = result
    _LAST_EXPORT = {
        "rows": test_rows.copy(),
        "actual_yield": y_test.copy(),
        "predicted_yield": pred_yield.copy(),
        "actual_low": c_test.copy(),
        "probability_low": probability.copy(),
    }
    _emit("complete", 1.0, "모델 평가와 원인 후보 분석이 완료됐습니다.")
    return _json(result)


def explain_case(source_index: int) -> str:
    if not _MODELS:
        raise RuntimeError("먼저 모델을 학습해 주세요.")
    position = _row_position(int(source_index))
    row = _DATA["X"][position].astype(float, copy=True)
    base = float(_MODELS["regression"].predict(row.reshape(1, -1))[0])
    contributions = []
    for idx, name in enumerate(_FEATURE_NAMES):
        changed = row.copy()
        changed[idx] = _TRAIN_MEDIANS[idx]
        median_prediction = float(_MODELS["regression"].predict(changed.reshape(1, -1))[0])
        contributions.append(
            {
                "feature": name,
                "contribution": _float(base - median_prediction),
                "case_value": _float(row[idx], 5),
                "train_median": _float(_TRAIN_MEDIANS[idx], 5),
            }
        )
    contributions.sort(key=lambda item: abs(item["contribution"]), reverse=True)
    payload = _case_payload(position)
    payload["method"] = "single-feature replacement with the training median"
    payload["contributions"] = contributions[:10]
    return _json(payload)


def what_if(source_index: int, changes_json: str) -> str:
    if not _MODELS:
        raise RuntimeError("먼저 교육용 scenario 모델을 학습해 주세요.")
    if _CONFIG["target_mode"] != "scenario":
        raise RuntimeError("What-if는 교육용 scenario 모델에서만 사용할 수 있습니다.")
    position = _row_position(int(source_index))
    changes = json.loads(changes_json)
    original = _DATA["X"][position].astype(float, copy=True)
    changed = original.copy()
    normalized_change = 0.0
    changed_count = 0
    applied = []

    for key, (feature, low, high) in CONTROLLABLE.items():
        if key not in changes:
            continue
        idx = _FEATURE_NAMES.index(feature)
        before = float(original[idx])
        after = float(np.clip(float(changes[key]), low, high))
        changed[idx] = after
        if not np.isclose(before, after, rtol=0.0, atol=max((high - low) * 1e-5, 1e-6)):
            changed_count += 1
            normalized_change += abs(after - before) / (high - low)
            applied.append({"variable": key, "before": _float(before, 4), "after": _float(after, 4)})

    if "maintenance" in changes:
        before_status = _maintenance_for_row(original)
        after_status = str(changes["maintenance"])
        if after_status not in {"Normal", "Required", "Scheduled"}:
            raise ValueError("지원하지 않는 유지보수 상태입니다.")
        for status in ["Normal", "Required", "Scheduled"]:
            changed[_FEATURE_NAMES.index(f"Maintenance_{status}")] = 1.0 if status == after_status else 0.0
        if before_status != after_status:
            changed_count += 1
            normalized_change += 0.5
            applied.append({"variable": "maintenance", "before": before_status, "after": after_status})

    reg = _MODELS["regression"]
    clf = _MODELS["classification"]
    before_yield = float(reg.predict(original.reshape(1, -1))[0])
    after_yield = float(reg.predict(changed.reshape(1, -1))[0])
    before_risk = float(clf.predict_proba(original.reshape(1, -1))[0, 1])
    after_risk = float(clf.predict_proba(changed.reshape(1, -1))[0, 1])
    delta = after_yield - before_yield
    count_penalty = 0.35 * changed_count
    magnitude_penalty = 2.0 * normalized_change
    score = delta - count_penalty - magnitude_penalty
    return _json(
        {
            "source_index": int(source_index),
            "before_yield": _float(before_yield),
            "after_yield": _float(after_yield),
            "yield_delta": _float(delta),
            "before_low_probability": _float(before_risk),
            "after_low_probability": _float(after_risk),
            "changed_variable_count": int(changed_count),
            "normalized_change": _float(normalized_change),
            "count_penalty": _float(count_penalty),
            "magnitude_penalty": _float(magnitude_penalty),
            "improvement_score": _float(score),
            "applied_changes": applied,
            "warning": "Model-based educational what-if only; not a real process recipe or change instruction.",
        }
    )


def export_predictions_csv(path: str) -> int:
    if _LAST_EXPORT is None:
        raise RuntimeError("먼저 모델을 학습해 주세요.")
    rows = _LAST_EXPORT["rows"]
    output = io.StringIO(newline="")
    writer = csv.writer(output)
    writer.writerow(
        [
            "source_row",
            "time_year",
            "target_mode",
            "actual_yield",
            "predicted_yield",
            "actual_low_or_fail",
            "predicted_low_probability",
            "predicted_low_at_0_5",
        ]
    )
    for idx, position in enumerate(rows):
        writer.writerow(
            [
                int(_DATA["source_index"][position]),
                int(_DATA["time_year"][position]),
                _CONFIG["target_mode"],
                f"{float(_LAST_EXPORT['actual_yield'][idx]):.4f}",
                f"{float(_LAST_EXPORT['predicted_yield'][idx]):.4f}",
                int(_LAST_EXPORT["actual_low"][idx]),
                f"{float(_LAST_EXPORT['probability_low'][idx]):.6f}",
                int(_LAST_EXPORT["probability_low"][idx] >= 0.5),
            ]
        )
    data = output.getvalue().encode("utf-8-sig")
    Path(path).write_bytes(data)
    return len(data)


def reset_session() -> None:
    global _MODELS, _CONFIG, _RESULT, _TRAIN_MEDIANS, _TEST_ROWS
    global _TEST_PRED_YIELD, _TEST_PROB_LOW, _LAST_EXPORT
    _MODELS = {}
    _CONFIG = None
    _RESULT = None
    _TRAIN_MEDIANS = None
    _TEST_ROWS = None
    _TEST_PRED_YIELD = None
    _TEST_PROB_LOW = None
    _LAST_EXPORT = None

