# TEST RESULTS

최종 검수 일자: 2026-07-12

이 문서는 자동 정적 검증, 로컬 Python 엔진 검증, HTTP·하위 경로 검증, 브라우저 UI 검증 결과를 기록합니다. 마지막 배포 환경에서는 CDN과 GitHub Pages 상태가 달라질 수 있으므로 `GITHUB_UPLOAD_GUIDE.md`의 업로드 후 확인도 수행해야 합니다.

## 검수 요약

| 영역 | 상태 | 결과 |
|---|---|---|
| 필수 파일·100 MB 제한 | 통과 | 26개 필수 항목, 최대 파일 14.55 MiB |
| NPZ shape·target 분리 | 통과 | 250,000 × 42, Original/Scenario 별도 배열 |
| JS·Worker 문법 | 통과 | Node syntax check |
| Python 문법 | 통과 | `py_compile` |
| QUICK Original 시간 분할 | 통과 | 기준선 수준·no-signal 판정 확인 |
| QUICK Scenario 시간 분할 | 통과 | 실제 학습 가능한 신호 확인 |
| STANDARD Scenario 시간 분할 | 통과 | 실제 학습 가능한 신호 확인 |
| 랜덤 분할·Random Forest | 통과 | QUICK 실제 엔진 실행 |
| 개별 사례·what-if | 통과 | 중앙값 대체 10개 후보, 9개 변경 penalty 계산 |
| JSON·CSV·HTML 다운로드 | 통과 | payload/report generator + browser CSV 1.0 MB |
| 375px·430px·데스크톱 | 통과 | iframe viewport 시각·overflow·font·button 측정 |
| GitHub Pages 하위 경로 | 통과 | `/fab-yield-ai-lab/` HTTP 200 경로 검수 |

## 확인된 모델 결과

수치는 고정 결과를 UI에 박아 넣지 않으며 브라우저가 실제로 다시 계산합니다. 아래는 엔진 정상 여부를 확인한 한 번의 로컬 실행 기록입니다.

### QUICK · Extra Trees · 시간 분할 · Original

- 학습 20,000행 / 테스트 20,000행
- 기준선 MAE 10.028
- 모델 MAE 10.116
- R² −0.025
- 다수 class 기준선 Accuracy 0.899
- 모델 Accuracy 0.899
- ROC-AUC 0.520
- F1 0.001
- 판정: `no-signal`

### QUICK · Extra Trees · 시간 분할 · Educational Scenario

- 학습 20,000행 / 테스트 20,000행
- 기준선 MAE 4.697
- 모델 MAE 2.144
- R² 0.784
- Accuracy 0.863
- ROC-AUC 0.939
- PR-AUC 0.889
- F1 0.798

### STANDARD · Extra Trees · 시간 분할 · Educational Scenario

- 학습 80,000행 / 테스트 50,000행
- 기준선 MAE 4.712
- 모델 MAE 1.924
- R² 0.827
- Accuracy 0.881
- ROC-AUC 0.952
- PR-AUC 0.913
- Recall 0.804
- Precision 0.838
- F1 0.820

동일 STANDARD 설정을 Pyodide ES module Worker가 연결된 실제 브라우저에서도 실행했습니다. 80,000행 학습과 50,000행 테스트가 완료됐고 R² 0.827, ROC-AUC 0.952, F1 0.820이 화면에 표시됐습니다.

### QUICK · Random Forest · 랜덤 분할 · Educational Scenario

- 학습 pool 167,500행 / 테스트 pool 82,500행에서 각각 20,000행 고정 표본
- 기준선 MAE 4.709
- 모델 MAE 2.136
- R² 0.786
- Accuracy 0.862
- ROC-AUC 0.935
- PR-AUC 0.880
- Recall 0.736
- Precision 0.833
- F1 0.782

시간 분할과 랜덤 분할 selector, Extra Trees와 Random Forest selector가 실제 engine config에 전달되는 것을 확인했습니다.

실행 환경, scikit-learn/Pyodide version, model implementation 차이로 마지막 소수점은 달라질 수 있습니다. Original은 기준선 수준, Scenario는 학습 가능이라는 방향이 바뀌면 split·feature·target을 재점검해야 합니다.

## 브라우저 기능 전수 확인

- 5개 상단 메뉴 모두 선택 상태와 panel 전환 확인
- 데이터 감사: 기본 5개 검사 실행, 결과 5개, progress 100%, `타깃 재검토 필요` 판정 확인
- 공정 지식: 11개 카드, 검색 결과 1개 필터, accordion 열기 확인
- Scenario QUICK: Pyodide 314.0.2, Python 3.14.2, NumPy 2.4.3, scikit-learn 1.8.0 연결 확인
- Original QUICK: 기준선 MAE 10.028 vs 모델 10.116, R² −0.025, Accuracy 0.899 vs 기준선 0.899, ROC-AUC 0.520, `no-signal` 확인
- 원인 분석: importance 12행, 분포 6행, case 14개, commonality 4종, preview 10행, DOE 3개, scenario Pareto 확인
- what-if: 초기 변경 0개와 score 0.00 확인. 온도를 813.06→300으로 바꿨을 때 변경 1개, 예측 66.18→75.26%, penalty 포함 score +7.01 확인. 복원 후 다시 0.00 확인
- 예측 CSV: 브라우저 Worker가 20,000개 테스트 행 CSV 약 1.0 MB 생성, 버튼 복구와 완료 알림 확인
- JSON/HTML: 순수 generator smoke test 8개 assertion 통과. JSON 1,936 bytes fixture, self-contained HTML 5,664 bytes fixture, scenario·한계·what-if 포함 확인. 실제 결과에서는 feature/commonality 행 수에 따라 더 커짐
- 새로고침 후 Worker·데이터를 다시 내려받아 Scenario QUICK 재실행 완료

## 반응형 확인

같은 하위 경로 페이지를 375px과 430px iframe viewport로 직접 렌더링하고 데스크톱과 비교했습니다.

- 375px 문서 client width 360px, body scroll width 360px: 의도하지 않은 가로 overflow 없음
- 430px 문서 client width 415px, body scroll width 415px: 의도하지 않은 가로 overflow 없음
- 상단 메뉴만 의도적으로 가로 scroll 가능
- body font 16px
- 공통 action button min-height 46px
- 375px에서는 hero headline 31px 보정 media query 적용
- 카드 1열, fact 2열, what-if 비교 세로 전환, 차트 width 100% 확인

데스크톱에서는 hero, 5단 nav, 2열 importance/ground-truth chart, 표가 겹치지 않는 것을 시각 확인했습니다.

## 하위 경로 HTTP 확인

정적 파일 전체를 `/fab-yield-ai-lab/` 아래에 배치한 로컬 HTTP 서버에서 다음 경로가 모두 HTTP 200을 반환했습니다.

- `index.html`
- `assets/styles.css`, `assets/app.js`, `assets/charts.js`
- `workers/yield-worker.mjs`
- `python/yield_lab.py`
- `data/dataset_summary.json`
- `data/yield_lab_250k.npz` (15,252,111 bytes)

## 자동 정적 검사

`scripts/validate_project.py` 결과:

- 105개 HTML ID 중복 없음
- app.js의 96개 DOM ID 참조 모두 존재
- Worker에 classic loader 없음
- `new Worker(..., { type: "module" })` 확인
- `document.baseURI`와 Worker base URL 상대 경로 확인
- 250,000 × 42 NPZ, 250,000 cause label 확인
- 원본·scenario target 별도 배열 확인
- 42개 feature에 식별자·검사 후 결과·타깃 누수 없음
- 모든 개별 파일 100 MiB 미만

## 전달된 원본 ZIP 제한

첨부된 원본 Kaggle ZIP은 CSV 압축 stream이 끝나기 전에 잘려 있었습니다. 복구된 171,074개 완전 행으로 추가 감사 항목을 직접 계산했고, 25만 행 전체 감사는 인계 ZIP의 감사 JSON을 사용했습니다. 브라우저 학습용 25만 행 NPZ는 온전하며 shape와 배열을 직접 검증했습니다.
