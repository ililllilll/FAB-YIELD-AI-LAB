# EDUCATIONAL SCENARIO METHOD

## 1. 목적과 표시 원칙

교육용 scenario는 원본 250,000개 공정 행을 유지하면서 예측·설명·what-if 실습이 가능한 별도 타깃을 만드는 장치입니다.

생성되는 열:

- `Scenario_Yield_Percentage`
- `Scenario_Low_Yield_Flag`
- `Scenario_Excursion_Source`
- `Scenario_Total_Penalty`

원본 `Yield_Percentage`와 `Pass_Fail_Status`는 수정하거나 덮어쓰지 않습니다.

반드시 함께 표시할 문장:

> Educational synthetic scenario labels; not original fab measurements or real recipes.

한국어 표현:

> 교육용 가상 scenario label이며, 실제 fab 측정 수율·실제 recipe·공정 변경 지시가 아닙니다.

## 2. 재현성

- random seed: 42
- 생성 코드: `python/prepare_yield_lab_data.py`
- 수율 범위 clip: 50.0~99.5%
- 저수율 threshold: 80.0%

실제 생성된 요약:

- 평균 82.2647%
- 표준편차 5.7902%p
- 저수율 비율 33.9636%

## 3. 교육용 material window

| Material | Temperature | Pressure | RF Power | Gas Flow | Deposition | Etch |
|---|---:|---:|---:|---:|---:|---:|
| Silicon | 430 | 2200 | 2100 | 250 | 4.8 | 7.0 |
| SOI | 500 | 2500 | 2400 | 270 | 5.4 | 6.2 |
| Silicon Carbide | 750 | 3000 | 3200 | 320 | 3.5 | 9.5 |
| Gallium Arsenide | 350 | 1800 | 1600 | 220 | 6.0 | 4.5 |

이 수치는 원본 데이터에서 과학적으로 추정한 최적점이나 실제 fab recipe가 아닙니다. 다양한 material별 비선형 학습 신호를 만들기 위해 정한 교육용 가상 중심점입니다.

## 4. Penalty 구조

recipe penalty는 중심점에서 벗어난 정도의 제곱을 scale로 나눈 뒤 cap을 적용합니다.

```text
clipped_square = min(((x − center) / scale)², 3)
```

적용 요인:

- Recipe: temperature, pressure, RF power, gas flow, deposition rate, etch rate
- Environment: particles, humidity
- Equipment: age, maintenance, downtime
- Interaction: high RF + low pressure, high temperature + low gas, old equipment + maintenance required

수율 생성식:

```text
Scenario Yield
= clip(98 − 0.48 × Σ(penalties) + Normal(0, 1.8), 50, 99.5)
```

가장 큰 penalty가 1.2 미만이면 dominant cause를 `Normal variation`으로 표시합니다. interaction penalty는 총수율에는 포함되지만 이번 데이터에서 dominant cause로 선택되지 않아 cause ID 목록은 12개입니다.

## 5. Ground truth 비교

`scenario_ground_truth.json`은 각 penalty의 평균, 95 percentile, 최대값을 담습니다. 사이트는 이 교육용 규칙 강도와 tree importance를 정규화해 비교합니다.

이 비교의 목적은 모델이 의도한 생성 규칙을 어느 정도 회복했는지 확인하는 것입니다. 실제 공정 원인을 발견했다는 뜻이 아닙니다.

## 6. 금지 표현

사용하지 않는 표현:

- 실제 최적 온도·압력
- fab에서 검증된 recipe
- 실제 수율 개선량
- 원인 확정
- 모델이 제시한 공정 처방

권장 표현:

- 교육용 가상 recipe window
- 모델 기반 what-if
- 점검 후보
- 추가 검증 후보
- DOE 요인·범위 후보
- 교육용 생성 규칙 재현

