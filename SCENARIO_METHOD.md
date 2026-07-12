# EDUCATIONAL SCENARIO METHOD

## 1. 목적

원본 250,000개 공정 record를 유지하면서 예측·설명·what-if 실습이 가능하도록 별도의 교육용 타깃을 생성합니다.

생성 열:

- `Scenario_Yield_Percentage`
- `Scenario_Low_Yield_Flag`
- `Scenario_Dominant_Penalty`
- `Scenario_Total_Penalty`

원본 `Yield_Percentage`와 `Pass_Fail_Status`는 수정하거나 덮어쓰지 않습니다.

## 2. `Scenario_Dominant_Penalty`의 정확한 의미

이 값은 교육용 수율 생성식에 포함된 여러 penalty 중 **한 행에서 값이 가장 큰 항목**입니다.

다음 의미가 아닙니다.

- 실제 fab excursion 원인
- 실제 root cause
- 검증된 불량 원인
- 실제 recipe 처방
- 공정 변경 지시

따라서 사용자 화면에서는 `교육용 지배 penalty`, `가상 penalty Pareto`로 표시합니다.

## 3. 재현성

- Random seed: 42
- 생성 코드: `python/prepare_yield_lab_data.py`
- 수율 clip: 50.0~99.5%
- 저수율 threshold: 80.0%
- 평균 scenario yield: 82.2647%
- 표준편차: 5.7902%p
- 저수율 비율: 33.9636%

## 4. 교육용 material window

| Material | Temperature | Pressure | RF Power | Gas Flow | Deposition | Etch |
|---|---:|---:|---:|---:|---:|---:|
| Silicon | 430 | 2200 | 2100 | 250 | 4.8 | 7.0 |
| SOI | 500 | 2500 | 2400 | 270 | 5.4 | 6.2 |
| Silicon Carbide | 750 | 3000 | 3200 | 320 | 3.5 | 9.5 |
| Gallium Arsenide | 350 | 1800 | 1600 | 220 | 6.0 | 4.5 |

이 값은 실제 최적 recipe가 아니라 교육용 비선형 신호를 만들기 위한 가상 중심점입니다.

## 5. Penalty 구조

```text
clipped_square = min(((x − center) / scale)², 3)

Scenario Yield
= clip(98 − 0.48 × Σ(penalties) + Normal(0, 1.8), 50, 99.5)
```

적용 항목:

- Recipe: temperature, pressure, RF power, gas flow, deposition rate, etch rate
- Environment: particles, humidity
- Equipment: age, maintenance, downtime
- Interaction: high RF + low pressure, high temperature + low gas, old equipment + maintenance required

## 6. 지배 penalty 분포의 한계

현재 생성 결과는 다음처럼 크게 치우쳐 있습니다.

- Recipe: temperature 121,214행
- Recipe: pressure 48,064행
- Recipe: RF power 36,234행
- Environment: particles 13,486행
- Normal variation 8행
- Equipment: downtime 5행

이는 현실적인 정상군과 희소 excursion을 주입한 데이터가 아니라 **모든 행에 연속적인 penalty를 계산한 simulator**입니다. 따라서 Pareto는 실제 이상 원인 빈도가 아니라 생성식에서 지배적인 penalty 항목의 분포입니다.

## 7. Original/Scenario 분리

- Original 모드: Yield_Percentage, Pass/Fail만 사용
- Scenario 모드: Scenario Yield, 정상/저수율, 교육용 지배 penalty 사용
- Original 개별 사례·차트·보고서에는 scenario penalty를 표시하지 않음
- What-if는 Scenario 모드에서만 활성화

## 8. 권장·금지 표현

권장 표현:

- 교육용 가상 recipe window
- 교육용 지배 penalty
- 가상 penalty Pareto
- 모델 기반 what-if
- 추가 검증 후보
- DOE 요인 후보

금지 표현:

- 실제 최적 온도·압력
- fab에서 검증된 recipe
- 실제 수율 개선량
- 실제 excursion 원인 확정
- 모델이 제시한 공정 처방
