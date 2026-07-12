# FAB YIELD AI LAB v1.2.0 FINAL

25만 개 반도체 공정 record를 이용해 **데이터 감사 → 수율 회귀·분류 → 연관성·공통성 분석 → 교육용 what-if**를 실습하는 GitHub Pages 정적 웹 프로젝트입니다.

서버, 로그인, API key가 필요하지 않습니다. 모델 학습과 평가는 ES module Web Worker 안의 Pyodide에서 사용자의 브라우저 내부로 실행되도록 구성되어 있습니다.

## v1.2 최종 수정 핵심

- 분류 다수 class 기준선을 **테스트 정답이 아니라 학습 label `c_train`**에서 결정합니다.
- 테스트 positive rate는 평가 지표와 PR-AUC 기준선에만 사용합니다.
- 실행 부담이 큰 FULL을 삭제하고 `QUICK / STANDARD / ADVANCED`로 재설계했습니다.
- 모바일 820px 이하에서는 QUICK을 기본 선택합니다.
- ADVANCED 선택 시 데스크톱·고메모리 권장 경고를 표시합니다.
- 결과가 없거나 실행 실패·중단·초기화 상태에서는 JSON·CSV·HTML 다운로드 버튼을 비활성화합니다.
- `Fab_ID`, `Equipment_ID`, `Production_Line`은 연속량이 아닌 범주 코드라고 표시합니다.
- `Downtime_Minutes`, `Remaining_Equipment_Life`는 측정 시점 확인이 필요한 feature라고 표시합니다.
- Original은 Pass/Fail, Scenario는 정상/저수율 및 교육용 지배 penalty 용어를 유지합니다.

## 데이터 트랙

### ORIGINAL DATA AUDIT

원본 ZIP과 CSV 250,000행 × 45열은 무결성 검사를 통과했습니다. 그러나 다음 문제 때문에 원본 수율 모델의 높은 성능을 주장하지 않습니다.

- `Functional_Dies > Total_Dies`: 74,485행, 29.794%
- 계산 수율과 원본 `Yield_Percentage` 상관: 약 −0.000336
- Pass 평균 수율 80.0271%, Fail 평균 수율 79.9591%
- 원본 QUICK 시간 분할: R² −0.0252, ROC-AUC 0.5199

### EDUCATIONAL SCENARIO LAB

원본 25만 행의 공정·환경·설비 feature를 유지하고 별도 교육용 target을 사용합니다.

- `Scenario_Yield_Percentage`
- `Scenario_Low_Yield_Flag`
- `Scenario_Dominant_Penalty`

이 값은 실제 fab 수율, 실제 recipe, 실제 excursion 원인이 아닙니다.

## 학습 모드

| 모드 | 학습 | 테스트 | Trees | Max depth | 용도 |
|---|---:|---:|---:|---:|---|
| QUICK | 20,000 | 20,000 | 36 | 16 | 모바일·빠른 수업 |
| STANDARD | 35,000 | 25,000 | 40 | 14 | 일반 데스크톱 실습 |
| ADVANCED | 50,000 | 30,000 | 48 | 16 | 데스크톱 고메모리 권장 |

전체 250,000행은 데이터 감사와 통계에 사용합니다. 브라우저 모델은 안정성을 위해 표본 제한을 둡니다.

## 실행

GitHub Pages 또는 HTTP 서버에서 실행해야 합니다. `index.html`을 `file://`로 직접 열면 Module Worker와 `fetch()`가 차단될 수 있습니다.

```bash
python -m http.server 8000
```

그 후 브라우저에서 `http://localhost:8000/`을 엽니다.

## 주요 구조

```text
index.html
assets/
  app.js
  charts.js
  knowledge.js
  report.js
  styles.css
workers/
  yield-worker.mjs
python/
  yield_lab.py
  prepare_yield_lab_data.py
data/
  yield_lab_250k.npz
  yield_lab_causes.npz
  full_audit_summary.json
  ...
scripts/
  validate_project.py
  model_smoke_test.py
  baseline_training_only_test.py
  download_state_test.mjs
  mode_terminology_test.mjs
  report_smoke_test.mjs
  subpath_url_test.mjs
```

## 검수 명령

```bash
python scripts/validate_project.py
python scripts/baseline_training_only_test.py
python scripts/model_smoke_test.py --mode original --preset quick --split time
python scripts/model_smoke_test.py --mode scenario --preset quick --split time
python scripts/model_smoke_test.py --mode scenario --preset advanced --split time
node scripts/mode_terminology_test.mjs
node scripts/download_state_test.mjs
node scripts/report_smoke_test.mjs
node scripts/subpath_url_test.mjs
```

세부 결과는 `TEST_RESULTS.md`, 데이터 처리 원칙은 `DATA_METHOD.md`, 원본 감사는 `DATA_AUDIT.md`를 확인합니다.
