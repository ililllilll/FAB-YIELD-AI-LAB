# DATA AUDIT · 250,000행 전체 직접 감사

## 1. 감사 범위

이번 v1.2 최종본의 감사는 전달된 원본 ZIP을 직접 압축 해제하고 원본 CSV 전체를 읽어 계산했습니다.

| 항목 | 확인 결과 |
|---|---|
| ZIP 무결성 | 통과 |
| ZIP 크기 | 27,293,645 bytes |
| ZIP SHA-256 | `97058b1986552afd2128e894538c8c856c4be858ccbaa78af6ff5589d52b9554` |
| CSV 크기 | 68,981,811 bytes |
| CSV SHA-256 | `2871ac608684033e420a57f876291fe09992955afc57bc50b75add99d1fba2f0` |
| CSV shape | 250,000행 × 45열 |
| 마지막 행 | 정상 확인 |

모든 세부 수치는 `data/full_audit_summary.json`에 저장되어 있습니다.

## 2. 결측과 중복

| 검사 | 결과 |
|---|---:|
| 전체 결측 cell | 41,237개 |
| `Defect_Type` 결측 | 41,237행, 16.4948% |
| 다른 열 결측 | 0행 |
| 완전 행 중복 | 0행 |

`Defect_Type` 결측군과 존재군의 `Defect_Count`는 거의 같습니다.

| 비교 | Type 결측 | Type 존재 |
|---|---:|---:|
| Defect_Count 평균 | 24.5309 | 24.5007 |
| Defect_Count=0 비율 | 2.0516% | 2.0248% |

따라서 결측을 `No Defect`로 자동 대체할 근거가 없습니다.

## 3. 식별자 반복

| 식별자 | 고유값 | 반복 ID에 속한 행 | 최대 출현 수 |
|---|---:|---:|---:|
| Wafer_ID | 49,670 | 248,356 | 17 |
| Batch_ID | 5,000 | 250,000 | 76 |
| Equipment_ID | 1,000 | 250,000 | 300 |

완전 행 중복은 없지만 ID는 반복됩니다. 공통성 분석에는 사용할 수 있으나 독립 표본 식별자 또는 모델 feature로 직접 넣으면 누수·과적합 위험이 있습니다.

## 4. Functional Dies와 수율 논리

| 검사 | 결과 |
|---|---:|
| `Functional_Dies > Total_Dies` | 74,485행, 29.794% |
| `Functional_Dies = Total_Dies` | 112행 |
| `Functional_Dies < Total_Dies` | 175,403행 |
| 계산 수율 범위 | 4.0080% ~ 399.2000% |
| 계산 수율과 원본 수율 상관 | −0.000336 |
| 계산 수율과 원본 수율 MAE | 48.1836%p |

계산 수율은 `100 × Functional_Dies / Total_Dies`로 정의했습니다. 약 30% 행에서 분자가 분모보다 크며 계산 수율 최대값이 399.2%이므로, 필드 정의를 확인하기 전 일반적인 die yield로 해석하면 안 됩니다.

## 5. Yield와 Pass/Fail 관계

| 구분 | 행 수 | 평균 Yield | 중앙값 |
|---|---:|---:|---:|
| Pass | 225,174 | 80.0271% | 80.02% |
| Fail | 24,826 | 79.9591% | 79.84% |

- Yield와 Fail 여부 상관: **−0.001760**
- Yield 80% 기준과 Pass/Fail label 일치율: **50.0984%**
- Pass인데 Yield 80% 미만인 행: **112,439행**
- Fail인데 Yield 80% 이상인 행: **12,315행**

Pass와 Fail의 평균 Yield가 거의 같고 80% 기준과도 사실상 무작위 수준으로 일치합니다. `Pass_Fail_Status`가 `Yield_Percentage`에서 직접 생성됐다고 보기 어렵습니다.

## 6. Yield와 검사·결함·품질 결과 변수 관계

| 변수 | Yield와 Pearson 상관 |
|---|---:|
| Inspection_Score | +0.002017 |
| Surface_Roughness_nm | −0.000999 |
| Thickness_Uniformity | −0.002472 |
| Defect_Count | −0.002320 |
| Defect_Density | +0.000366 |
| Critical_Defect_Flag | +0.001338 |
| Functional_Dies | +0.002469 |
| Total_Dies | +0.002510 |
| Process_Efficiency_Score | +0.004556 |
| Quality_Risk_Score | +0.000534 |
| Production_Cost_USD | +0.000374 |

모두 절댓값 0.005 미만입니다. 수율, 결함, 검사, 품질 위험, 비용이 서로 독립적으로 생성됐을 가능성을 의심해야 합니다.

## 7. Critical flag와 severity

| Defect_Severity | 행 수 | Flag=1 비율 |
|---|---:|---:|
| Critical | 62,419 | 10.1299% |
| High | 62,730 | 10.0972% |
| Low | 62,212 | 9.9257% |
| Medium | 62,639 | 9.8565% |

모든 severity에서 약 10%로 비슷합니다. `Critical_Defect_Flag`가 `Critical` severity를 직접 뜻한다고 가정할 수 없습니다.

## 8. 시간 필드

- Timestamp vs Month: 100% 일치
- Timestamp vs Quarter: 100% 일치
- Timestamp vs Day_of_Week: 100% 일치
- Timestamp 범위: 2023-01-01 00:03 ~ 2025-12-30 23:53

시간 파생 필드는 내부적으로 일관됩니다.

## 9. 모델링 영향

기본 수율 예측 feature에서 다음을 제외합니다.

- 직접 식별자: Wafer_ID, Batch_ID
- 검사 후 결과: Inspection, Roughness, Uniformity, Defect 계열
- 타깃·결과: Yield, Pass/Fail, Functional/Total Dies, efficiency, risk, cost

원본 타깃은 높은 성능을 만들기 위한 데이터가 아니라 **학습 신호가 있는지 검증하는 Original Target Validation** 용도로만 사용합니다.

## 10. 결론

원본 파일 자체는 정상적으로 전달되었지만, 원본 변수들의 의미 관계는 신뢰하기 어렵습니다. 따라서 이 프로젝트의 핵심 학습은 “큰 데이터셋과 높은 모델 복잡도보다 먼저 타깃 정의, 필드 관계, 측정 시점, 데이터 생성 규칙을 검증해야 한다”는 것입니다.
