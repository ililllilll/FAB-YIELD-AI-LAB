# DATA METHOD

## 1. 모델링 단위와 타깃 분리

브라우저 모델 행렬은 250,000행 × 42열 `float32`입니다. 한 행은 원본 CSV의 한 공정 record에 대응하고 `source_index`로 원본 행 위치를 추적합니다.

두 타깃 트랙은 서로 다른 배열로 저장합니다.

| 트랙 | 회귀 타깃 | 분류 타깃 | 목적 |
|---|---|---|---|
| Original | `y_original_yield` | `y_original_fail` | 원본 타깃에 학습 신호가 있는지 검증 |
| Educational Scenario | `y_scenario_yield` | `y_scenario_low` | 예측·설명·what-if 교육 실습 |

코드 경로에서도 `target_mode`에 따라 한 쌍만 선택하며 두 타깃을 합치지 않습니다.

## 2. 기본 feature 정책

기본 feature는 공정 이전 또는 공정 중 알 수 있는 값으로 제한합니다.

- 공정: 온도, 압력, 시간, 증착률, 식각률, 전압, 전류, RF Power, Gas Flow
- 환경: 청정실 온도, 습도, 입자 수
- wafer·소재: 직경, layer 수, 소재, wafer age
- 설비: 가동률, 설비 age, 유지보수 상태, downtime, remaining life
- 그룹: Fab number, Production Line, Equipment number
- 시간: 월, 분기, 요일 one-hot, 월·시간 cyclic encoding

범주형 변수는 `Material_*`, `Maintenance_*`, `Day_*` one-hot 열로 변환했습니다. `Fab_ID`와 `Equipment_ID`는 제공된 접두사 뒤 숫자만 교육용 그룹 feature로 사용합니다. 이 숫자 인코딩은 본질적인 거리나 순서를 뜻하지 않으며 tree model의 그룹 분기 편의를 위한 표현입니다.

기본 제외 대상:

- 직접 식별자: `Wafer_ID`, `Batch_ID`
- 검사 후 결과: `Inspection_Score`, `Surface_Roughness_nm`, `Thickness_Uniformity`, `Defect_Count`, `Defect_Density`, `Defect_Type`, `Defect_Severity`, `Critical_Defect_Flag`
- 원본 타깃·결과: `Yield_Percentage`, `Pass_Fail_Status`, `Functional_Dies`, `Total_Dies`, `Process_Efficiency_Score`, `Quality_Risk_Score`, `Production_Cost_USD`

## 3. 데이터 분할

고정 random seed는 42입니다.

- 기본 시간 분할: 2023~2024년 학습 pool, 2025년 테스트 pool
- 비교용 랜덤 분할: 전체 행을 class 비율을 보존해 67% 학습, 33% 테스트

각 학습 모드는 split pool 안에서 seed 42 기반 고정 표본을 사용합니다.

| 모드 | 학습 행 | 테스트 행 | Trees | Max depth | Min leaf |
|---|---:|---:|---:|---:|---:|
| QUICK | 20,000 | 20,000 | 36 | 16 | 3 |
| STANDARD | 80,000 | 50,000 | 80 | 22 | 2 |
| FULL | 해당 split 전체 | 해당 split 전체 | 110 | 26 | 2 |

FULL은 전수 split을 사용해 브라우저 메모리와 시간이 많이 필요합니다. `n_jobs=1`로 실행해 Web Worker 환경의 thread 제약을 피합니다.

## 4. 모델과 기준선

선택 가능한 모델은 `RandomForestRegressor/Classifier`와 `ExtraTreesRegressor/Classifier`입니다.

회귀 기준선은 학습 타깃 평균을 모든 테스트 행에 예측합니다.

- 기준선 MAE
- 모델 MAE
- RMSE
- R²

분류 기준선은 테스트에서 학습 pool의 구조를 흉내 내지 않고 가장 많은 class를 예측하는 단순 다수 class 기준입니다. ROC-AUC 기준선은 0.5, PR-AUC 기준선은 테스트 positive rate입니다.

- Accuracy와 다수 class 기준선 Accuracy
- ROC-AUC와 기준선 0.5
- PR-AUC와 positive-rate 기준선
- Recall, Precision, F1, confusion matrix

Classifier에는 class imbalance 보정을 적용합니다. 따라서 threshold 0.5의 Recall·Precision은 보정하지 않은 모델과 다를 수 있습니다.

## 5. 전역·개별 해석

전역 importance는 회귀와 분류 tree importance를 각각 합 1로 정규화한 뒤 평균합니다. 상관 feature 간 중요도가 나뉠 수 있으며 인과관계가 아닙니다.

개별 사례는 한 feature만 학습 데이터 중앙값으로 바꾸고 예측 수율이 얼마나 변하는지 계산합니다.

```text
개별 기여 후보 = 원래 예측 − 해당 feature 중앙값 대체 예측
```

이 값은 single-feature replacement sensitivity이며 SHAP, 물리적 효과, 인과효과가 아닙니다.

## 6. Commonality와 분포

- Fab, Line, Equipment, Material은 테스트 표본에서 실제 선택 타깃의 평균 수율과 저수율/Fail 비율을 계산합니다.
- 월별 저수율 비율은 테스트 표본의 `Month`를 사용합니다.
- Batch는 모델 행렬에 직접 식별자를 넣지 않았기 때문에 별도 2,000행 preview만 사용하고 표본 점검으로 표시합니다.
- 적은 표본 그룹은 제외하고 저수율 비율이 큰 그룹을 점검 후보로 정렬합니다.

## 7. What-if score

교육용 scenario 모델에서만 활성화합니다.

```text
개선 점수
= 변경 후 예측 수율 − 변경 전 예측 수율
− 0.35 × 변경 변수 수
− 2.0 × Σ(|변경량| / UI 허용 범위)
```

유지보수 상태 변경은 정규화 변경량 0.5로 계산합니다. UI 범위를 벗어난 값은 범위 안으로 clip합니다. 이 score는 교육용 모델의 최소 변경 사고 훈련일 뿐 실제 공정 최적화 목적함수가 아닙니다.

## 8. 브라우저·보안 구조

- ES module Worker + `pyodide.mjs`
- classic Worker loader 미사용
- NumPy, SciPy, scikit-learn은 Pyodide CDN에서 로드
- NPZ와 Python 코드는 동일 GitHub Pages 하위 경로에서 상대 URL로 로드
- 원본·전처리 데이터와 모델 결과의 외부 전송 없음
- 중단 버튼은 Worker를 terminate해 계산과 메모리를 즉시 해제

