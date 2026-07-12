# FAB YIELD AI LAB

25만 개 공정 데이터로 수율을 예측하고, 원인을 추적하고, 조건을 개선하는 브라우저 기반 교육용 실습 도구입니다.

이 프로젝트는 기존 WM811K AI LAB과 별개의 새 GitHub Pages 정적 프로젝트입니다. 서버·로그인·API key가 필요하지 않으며 모델 학습, 평가, 개별 사례 해석, what-if 계산은 사용자의 브라우저 안에서 실행됩니다.

## 가장 중요한 데이터 원칙

- 원본 `Yield_Percentage`와 교육용 `Scenario_Yield_Percentage`를 절대 혼합하거나 덮어쓰지 않습니다.
- 원본 타깃은 공정 이전 변수에서 기준선보다 나아지는 학습 신호가 확인되지 않았습니다. 이 낮은 성능을 그대로 표시합니다.
- 교육용 scenario는 동일한 250,000개 공정 행에 고정 seed 42와 공개된 가상 penalty 규칙을 적용한 별도 label입니다.
- 교육용 scenario는 실제 fab 측정 수율, 실제 recipe, 공정 변경 지시가 아닙니다.
- 기본 모델은 직접 식별자, 검사 후 결과, 타깃·결과 변수를 제외한 42개 사전 feature만 사용합니다.
- Feature importance, 분포 차이, commonality는 원인 확정이 아니라 점검·추가 검증·DOE 후보입니다.

## 다섯 개 실습 메뉴

1. **데이터 품질 감사**: 결측, die 논리 모순, 수율 일치, 시간 파생 필드, 타깃 신호, 누수 feature를 점검합니다.
2. **수율 AI 실습**: Original/Scenario, Extra Trees/Random Forest, QUICK/STANDARD/FULL, 시간/랜덤 분할을 선택해 회귀와 분류를 실제 실행합니다.
3. **원인·공통성 분석**: 전역 중요도, 개별 행의 중앙값 대체 기여 후보, 정상/저수율 분포, Fab/Line/Equipment/Material, 월별 비율, 교육용 원인 Pareto를 표시합니다.
4. **조건 개선 챌린지**: 아홉 개 조건을 바꾸고 예측 수율 변화에서 변수 수와 변경량 penalty를 뺀 교육용 점수를 계산합니다.
5. **공정 데이터 지식**: 수율, 데이터 누수, 기준선, 분할, 불균형, commonality, excursion, SPC·DOE 연결을 설명합니다.

## 브라우저 실행 구조

```text
index.html
  └─ assets/app.js
       └─ new Worker(..., { type: "module" })
            └─ workers/yield-worker.mjs
                 ├─ Pyodide pyodide.mjs
                 ├─ python/yield_lab.py
                 └─ data/yield_lab_250k.npz + metadata
```

Worker는 ES module 방식이며 구형 classic Worker loader를 사용하지 않습니다. 모든 경로는 `document.baseURI` 기준 상대 URL로 계산해 `https://사용자.github.io/저장소명/` 같은 GitHub Pages 하위 경로에서 동작합니다.

## 데이터 파일

- `yield_lab_250k.npz`: 250,000행 × 42개 모델 feature, 원본/교육용 회귀·분류 target, 원본 행 번호, 연도
- `yield_lab_causes.npz`: 교육용 dominant penalty cause ID
- `feature_names.json`, `cause_names.json`: 모델 열·원인 이름
- `dataset_summary.json`: 25만 행 원본 감사와 scenario 요약
- `scenario_ground_truth.json`: 교육용 penalty 통계
- `representative_cases.json`: human-readable 대표 사례
- `yield_lab_preview_2000.csv`: Batch/Equipment 표본 공통성 표시용 preview
- `data_provenance.json`: 출처·라이선스 표현 범위·전달된 원본 ZIP 상태

`assets/report.js`는 결과 JSON payload와 self-contained 학생 HTML 보고서를 데이터 처리와 분리된 순수 함수로 생성합니다.

브라우저는 원본 45열 CSV를 매번 파싱하지 않습니다. 약 15 MB의 압축 NPZ를 한 번 받아 Pyodide 메모리에서 해제합니다. 모든 개별 파일은 100 MB 미만입니다.

## 로컬 실행

보안 정책 때문에 `index.html`을 더블클릭한 `file://` 환경에서는 Worker와 `fetch()`가 동작하지 않습니다.

```bash
python -m http.server 8000
```

그다음 `http://localhost:8000/`을 엽니다. GitHub Pages 업로드 방법은 `GITHUB_UPLOAD_GUIDE.md`를 따르세요.

## 결과 다운로드

- 결과 JSON: 데이터 출처, 감사 요약, 설정, 기준선과 모델 지표, 분석 후보, 최신 what-if
- wafer별 예측 CSV: 테스트 행의 source row, 실제·예측 수율, 실제 class, 저수율 확률
- self-contained HTML: 학생 실습 요약, 원본 감사, feature 정책, 분할, 기준선, 모델 성능, 공통성, what-if, 한계

## 문서

- `DATA_METHOD.md`: 모델 입력, 분할, 학습 모드, 지표, 해석 방법
- `DATA_AUDIT.md`: 원본 데이터의 확인된 문제와 감사 범위
- `SCENARIO_METHOD.md`: 교육용 scenario 생성 논리와 금지 표현
- `TEST_RESULTS.md`: 자동·수동 테스트 결과와 남은 외부 환경 확인 사항
- `GITHUB_UPLOAD_GUIDE.md`: 새 저장소 업로드와 Pages 활성화 절차

검수 스크립트:

- `python scripts/validate_project.py`: 필수 파일, 100 MB, DOM ID, Worker 방식, NPZ, 누수 feature 검사
- `python scripts/model_smoke_test.py --mode scenario --model extra_trees --preset quick --split time`: 브라우저 Python 엔진과 동일한 로컬 smoke test
- `node scripts/report_smoke_test.mjs`: 결과 JSON과 self-contained HTML 보고서 생성 검사

## 데이터 출처와 라이선스 표현

출처 페이지: <https://www.kaggle.com/datasets/roshaaann30/semiconductor-yield-analytics-dataset>

제공된 ZIP 파일 안에는 라이선스 메타데이터가 없었습니다. 따라서 이 저장소는 라이선스명을 추측해 적지 않습니다. 재배포·2차 이용 전 Kaggle 원문 페이지의 현재 라이선스 조건을 직접 확인하세요. 제공 파일만으로 실제 fab에서 취득된 데이터임을 입증할 수도 없으므로, 사이트 역시 “Kaggle-hosted dataset”으로만 표현합니다.
