# DATA AUDIT

## 1. 감사 범위와 증거 등급

이번 전달 파일은 세 종류였습니다.

1. Kaggle 원본 ZIP
2. 기존 WM811K AI LAB 참고 소스 ZIP
3. 25만 행 prepared NPZ, 감사 JSON, scenario 생성 코드, 참조 모델 결과를 포함한 인계 ZIP

전달된 Kaggle 원본 ZIP은 중앙 디렉터리가 없고 두 번째 CSV 압축 stream이 끝나기 전에 잘린 불완전 파일이었습니다.

- 받은 archive 크기: 18,677,760 bytes
- CSV header에 기록된 기대 압축 크기: 27,292,431 bytes
- 복구된 CSV raw bytes: 47,205,241 bytes
- 복구된 완전 행: 171,074행

따라서 감사 결과를 다음처럼 구분합니다.

- **25만 행 전체 감사 산출물**: 인계 ZIP의 `03_DATA_AUDIT_REPORT.json`, `prepared_data/dataset_summary.json`, 참조 모델 결과
- **복구 행 추가 점검**: 원본 ZIP에서 복구한 171,074개 완전 행으로 직접 계산한 severity/flag, missing 구조, 중복
- **25만 행 브라우저 모델**: 온전한 `yield_lab_250k.npz`의 250,000행 × 42열을 직접 확인해 사용

## 2. 25만 행 전체 감사 결과

| 검사 | 결과 | 모델링 영향 |
|---|---:|---|
| 원본 shape | 250,000행 × 45열 | 규모·열 수 확인 |
| `Defect_Type` 결측 | 41,237행, 16.4948% | 결측을 “결함 없음”으로 임의 대체 금지 |
| 다른 열 결측 | 0행 | 결측 없음이 의미 일관성을 보장하지 않음 |
| `Functional_Dies > Total_Dies` | 74,485행, 29.794% | 일반적인 die yield 관계와 모순, 정의 확인 필요 |
| 계산 수율과 원본 수율 상관 | −0.00033599 | 같은 수율 개념이라고 보기 어려움 |
| 계산 수율과 원본 수율 MAE | 48.1836%p | 값 차이가 매우 큼 |
| Timestamp vs Month | 100% | 일치 |
| Timestamp vs Quarter | 100% | 일치 |
| Timestamp vs Day_of_Week | 100% | 일치 |
| Pass 비율 | 90.0696% | 약 90:10 class imbalance |
| Fail 비율 | 9.9304% | Accuracy 단독 해석 금지 |

계산 수율은 `100 × Functional_Dies / Total_Dies`로 정의했습니다. 분모가 0인 행은 인계 감사 결과에서 보고되지 않았으나, 실제 재감사에서는 별도 확인해야 합니다.

## 3. 원본 타깃 model probe

인계 감사에서 공정·환경·설비 사전 변수만 사용한 Extra Trees sample probe 결과:

| Task | Model | Baseline | 판정 |
|---|---:|---:|---|
| Yield 회귀 MAE | 10.0334 | 평균 기준선 10.0100 | 기준선보다 나쁨 |
| Yield 회귀 R² | −0.0070 | 평균 예측은 약 0 | 학습 신호 없음 |
| Fail ROC-AUC | 0.4858 | 0.5000 | 무작위 수준 |
| Fail F1 at 0.5 | 0.0000 | 다수 class와 유사 | 희소 Fail 검출 실패 |
| Accuracy | 0.90025 | 다수 class 0.90025 | 개선 없음 |

최종 브라우저 QUICK 시간 분할을 직접 재실행한 결과도 원본 회귀 R² −0.025, ROC-AUC 약 0.520, Accuracy가 다수 class 기준선과 거의 같은 방향이었습니다. 표본과 모델 parameter에 따라 마지막 소수점은 달라져도 결론은 동일합니다.

## 4. 171,074개 복구 행 추가 점검

### Complete-row duplicate와 identifier 반복

- 완전 행 전체 중복: 0
- 중복으로 표시되는 `Wafer_ID` occurrence: 122,688
- 중복으로 표시되는 `Batch_ID` occurrence: 166,074

행 전체 중복이 없더라도 ID가 반복됩니다. 이는 batch 공통성 분석에는 사용할 수 있지만, ID 의미를 확인하지 않고 독립 wafer 식별자나 모델 feature로 사용하면 누수·과적합 위험이 있습니다.

### `Critical_Defect_Flag` vs `Defect_Severity`

| Severity | Flag=1 비율 |
|---|---:|
| Critical | 10.136% |
| High | 10.206% |
| Medium | 9.914% |
| Low | 9.907% |

Critical severity에서만 flag가 높지 않았고 모든 등급이 약 10%였습니다. `Critical_Defect_Flag`가 severity의 Critical을 직접 뜻한다고 가정할 근거가 없습니다.

### `Defect_Type` missing vs `Defect_Count`

| 비교 | Type 결측 | Type 존재 |
|---|---:|---:|
| Defect_Count 평균 | 24.6125 | 24.5055 |
| Defect_Count=0 비율 | 2.000% | 2.010% |

결측은 Defect_Count가 0이어서 생긴 것으로 보이지 않습니다. 결측 type을 `No Defect`로 자동 대체하면 잘못된 의미를 만들 수 있습니다.

## 5. 모델 사용 금지 또는 별도 검증 대상

- 직접 식별자: Wafer_ID, Batch_ID
- 검사 후 결과: inspection, roughness, uniformity, defect 계열
- 타깃·결과: Yield, Pass/Fail, Functional/Total Dies, efficiency, risk, cost

이 열은 EDA와 감사에는 사용할 수 있지만 공정 전 수율 예측 기본 feature에는 포함하지 않습니다.

## 6. 결론

원본 타깃에서 높은 예측 성능을 주장할 수 없습니다. 이는 웹사이트 구현 실패가 아니라 “AI 적용 전 타깃 정의, 생성 과정, 필드 논리, 예측 시점을 검증해야 한다”는 핵심 학습 결과입니다. 예측·해석·what-if 실습은 별도 표시된 교육용 scenario에서만 수행합니다.

