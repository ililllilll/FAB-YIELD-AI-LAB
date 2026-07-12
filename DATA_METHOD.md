# DATA METHOD · v1.2.0 FINAL

## 1. 브라우저 모델 데이터

브라우저 모델 행렬은 250,000행 × 42열 `float32`입니다. 한 행은 원본 CSV의 공정 record 하나에 대응하며 `source_index`로 원본 행 위치를 추적합니다.

타깃은 서로 다른 배열로 보관합니다.

- Original: `y_original_yield`, `y_original_fail`
- Educational: `y_scenario_yield`, `y_scenario_low`
- 교육용 지배 penalty: 별도 `yield_lab_causes.npz`

두 타깃은 혼합하지 않습니다.

## 2. Feature 정책

기본 모델은 예측 시점 이전 또는 공정 중에 확인 가능한 것으로 해석한 feature만 사용합니다.

기본 제외:

- 직접 식별자: Wafer_ID, Batch_ID
- 검사 후 결과: Inspection, roughness, uniformity, defect 관련 열
- 타깃·결과: Yield, Pass/Fail, Functional/Total Dies, efficiency, risk, cost

### 범주 코드 주의

`Fab_ID`, `Equipment_ID`, `Production_Line`은 물리적 크기나 거리를 뜻하지 않는 범주 코드입니다. 현재 전처리에서는 접두사 뒤 숫자를 tree model의 그룹 분기용으로 사용하지만 숫자 차이에 연속적인 의미가 있다고 해석하면 안 됩니다.

### 생성 시점 확인 필요

`Downtime_Minutes`와 `Remaining_Equipment_Life`는 원본 설명만으로 예측 시점 이전에 확정되는 값인지 분명하지 않습니다. 실제 적용 전 다음을 확인해야 합니다.

- 누적 기간과 집계 종료 시각
- wafer 공정 시작 전에 알 수 있었는지
- 검사나 사후 유지보수 기록으로 갱신되는지

## 3. 데이터 분할

기본 시간 분할:

- 학습 pool: 2023~2024년, 166,924행
- 테스트 pool: 2025년, 83,076행

비교용 랜덤 분할은 고정 seed 42와 stratification을 사용합니다.

## 4. 학습 모드

| 모드 | 학습 제한 | 테스트 제한 | Trees | Max depth | Min leaf |
|---|---:|---:|---:|---:|---:|
| QUICK | 20,000 | 20,000 | 36 | 16 | 3 |
| STANDARD | 35,000 | 25,000 | 40 | 14 | 4 |
| ADVANCED | 50,000 | 30,000 | 48 | 16 | 4 |

FULL은 제거했습니다. 초기 8만/4만·64 trees ADVANCED 후보는 로컬 제한 시간 안에 완료되지 않아 브라우저용으로 부적합하다고 판단했습니다. 최종 ADVANCED는 실제 완료된 5만/3만·48 trees로 낮췄습니다.

모든 모델은 seed 42, `n_jobs=1`을 사용합니다.

## 5. 회귀 기준선

학습 타깃 평균을 모든 테스트 행에 예측합니다.

- Baseline MAE
- Model MAE
- RMSE
- R²

## 6. 분류 기준선과 누수 방지

다수 class 기준선은 **학습 label `c_train`의 양성 비율만** 보고 결정합니다.

```python
train_positive_rate = mean(c_train)
majority_class = 1 if train_positive_rate >= 0.5 else 0
```

테스트 label `c_test`는 다음 평가에만 사용합니다.

- Accuracy, Recall, Precision, F1
- ROC-AUC, PR-AUC
- 혼동행렬
- 테스트 positive rate 및 PR-AUC no-skill 기준

결과 JSON에는 다음 감사 필드를 포함합니다.

- `baseline.majority_source = "training_labels_only"`
- `baseline.train_positive_rate`
- `classification.positive_rate` — 테스트 평가 비율

## 7. Original과 Scenario 표시

Original:

- Yield_Percentage
- Pass/Fail
- Pass군 vs Fail군
- Fail 비율

Scenario:

- Scenario Yield
- 정상/저수율
- 교육용 지배 penalty
- 가상 penalty Pareto

Original 결과에는 scenario penalty와 what-if를 포함하지 않습니다.

## 8. 공통성·해석

Fab, Line, Equipment, Material 그룹별 평균 수율과 양성 비율을 계산합니다. Feature importance, 분포 차이, commonality는 인과관계가 아니라 추가 로그 확인·계측·DOE 후보입니다.

## 9. 다운로드 상태

JSON·CSV·HTML 다운로드는 완전한 모델 결과가 있을 때만 활성화됩니다.

비활성 상태:

- 최초 로드
- 새 실행 시작 후 결과 생성 전
- 실행 실패
- 사용자 중단
- 초기화
- CSV 생성 중인 해당 버튼

## 10. GitHub Pages 실행 구조

- `new Worker(..., {type: "module"})`
- Pyodide `pyodide.mjs`
- classic worker `importScripts()` 미사용
- `document.baseURI`와 Worker `baseUrl` 기준 상대경로
- GitHub Pages 저장소 하위 경로 지원
- 개별 파일 100 MiB 미만
