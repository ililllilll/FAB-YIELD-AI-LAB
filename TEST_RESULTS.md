# TEST RESULTS · v1.2.0 FINAL

검수일: 2026-07-13

## 1. 정적·데이터 무결성

`python scripts/validate_project.py`

통과 항목:

- 필수 파일 26개 이상 존재
- 개별 파일 모두 100 MiB 미만
- 최대 파일 `data/yield_lab_250k.npz` 약 14.55 MiB
- HTML ID 중복 없음
- app.js DOM 참조 누락 없음
- ES module Worker 사용, classic loader 없음
- App/Worker build `1.2.0` 일치
- GitHub Pages 하위 경로 상대 URL 구조 확인
- FULL 제거, ADVANCED 존재
- 다운로드 초기 비활성화
- 모바일 QUICK 기본 처리와 ADVANCED 경고 존재
- 범주 코드·feature 생성 시점 경고 존재
- 250,000행 × 42열 NPZ와 타깃 분리 확인
- 250,000행 전체 감사 핵심 수치 확인

결과: **통과**

## 2. 분류 기준선 학습 데이터 전용 테스트

`python scripts/baseline_training_only_test.py`

의도적으로 테스트 label은 양성 80%, 학습 label은 양성 20%로 구성했습니다.

결과:

- 기준선 majority class: 0
- 기준선 결정 근거: 학습 positive rate 0.2
- 테스트 positive rate 0.8은 majority class 선택에 미사용
- `majority_source`: `training_labels_only`

결과: **통과**

## 3. QUICK Original 실제 엔진 실행

명령:

```bash
python scripts/model_smoke_test.py --mode original --model extra_trees --preset quick --split time
```

로컬 CPython/scikit-learn 실행 결과:

- 학습/테스트: 20,000 / 20,000
- 최종 ZIP 재압축 해제 실행 시간: 약 11.40초
- Peak RSS: 약 633,640 KB
- Baseline MAE: 10.027956
- Model MAE: 10.115564
- RMSE: 11.721743
- R²: −0.025229
- Accuracy: 0.898900
- Baseline Accuracy: 0.899150
- ROC-AUC: 0.519852
- PR-AUC: 0.107057
- F1: 0.000988
- 기준선 majority source: training labels only

판정: **원본 타깃 학습 신호 없음**

## 4. QUICK Scenario 실제 엔진 실행

- 학습/테스트: 20,000 / 20,000
- 최종 ZIP 재압축 해제 실행 시간: 약 10.67초
- Peak RSS: 약 631,480 KB
- Baseline MAE: 4.696817
- Model MAE: 2.143533
- RMSE: 2.695580
- R²: 0.784122
- Accuracy: 0.862700
- ROC-AUC: 0.938669
- PR-AUC: 0.889342
- F1: 0.797969

판정: **교육용 생성 규칙 신호 학습 정상**

## 5. ADVANCED Scenario 실제 엔진 실행

초기 후보 80,000/40,000·64 trees는 10분 제한 안에 완료되지 않아 폐기했습니다. 최종 설정을 50,000/30,000·48 trees로 낮춘 뒤 실행했습니다.

- 최종 ZIP 재압축 해제 실행 시간: 약 24.34초
- Peak RSS: 약 448,768 KB
- Baseline MAE: 4.710764
- Model MAE: 2.026090
- RMSE: 2.550080
- R²: 0.807525
- Accuracy: 0.874067
- ROC-AUC: 0.947770
- PR-AUC: 0.905269
- F1: 0.815779

결과: **완료·통과**

주의: 이 수치는 로컬 CPython 기준입니다. Pyodide·모바일 브라우저에서는 실행 시간과 메모리 사용량이 더 커질 수 있습니다.

## 6. 다운로드 산출물 실제 생성

동일 Python 엔진의 QUICK Scenario 결과로 실제 생성했습니다.

- 예측 CSV: 20,000개 테스트 예측, 약 988 KiB
- 결과 JSON: 약 41 KiB
- self-contained HTML 보고서: 약 7.5 KiB
- case explanation 및 what-if 결과 포함
- HTML doctype, Scenario 경고, 프로젝트 버전 확인

`node scripts/download_state_test.mjs` 결과:

- 결과 없음: 3개 버튼 비활성
- 정상 결과 있음: 활성
- 실행 중: 비활성
- 오류·중단·초기화 코드 경로에 결과 폐기 및 비활성 처리 존재

결과: **통과**

## 7. Original/Scenario 용어와 보고서

- Original: Pass/Fail, Pass군 vs Fail군, 월별 Fail 비율
- Scenario: 정상/저수율, 정상군 vs 저수율군, 월별 저수율 비율
- Original JSON·보고서에는 scenario penalty와 what-if 비포함
- Scenario 보고서에는 `Scenario_Dominant_Penalty` 교육용 경고 포함

`node scripts/mode_terminology_test.mjs` 및 `node scripts/report_smoke_test.mjs`: **통과**

## 8. 모바일·데스크톱 레이아웃

Chromium에 최종 HTML과 CSS를 직접 주입해 다음 viewport로 렌더링했습니다.

- 375 × 812
- 430 × 932
- 1440 × 1000

확인 결과:

- 페이지 전체 수평 overflow 없음
- 375px·430px에서 QUICK 기본 표시
- 다운로드 3개 버튼 초기 비활성
- 1열 컨트롤과 버튼 폭 정상
- 데스크톱 2열 모델 레이아웃 정상

스크린샷은 검수 환경에서 확인했습니다.

제한: 이 환경의 Chromium은 `localhost`, `file://`, 임의 테스트 도메인 탐색을 관리자 정책으로 차단했습니다. 따라서 실제 HTTP 페이지 내 Pyodide Worker 클릭 실행은 완료했다고 표시하지 않습니다. 정적 Chromium 렌더, 동일 Python 엔진 실행, JS 함수 테스트로 대체했습니다.

## 9. 하위 경로·Worker·Pyodide 경로

`node scripts/subpath_url_test.mjs`

예시 저장소 기준 확인 URL:

- `/FAB-YIELD-AI-LAB/workers/yield-worker.mjs`
- `/FAB-YIELD-AI-LAB/python/yield_lab.py`
- `/FAB-YIELD-AI-LAB/data/yield_lab_250k.npz`

- `document.baseURI` 기준 Worker 생성 확인
- Worker `baseUrl` 기준 Python·data 파일 요청 확인
- `pyodide.mjs` ES module loader 확인
- classic `importScripts()` 없음

결과: **통과**

## 10. 배포 후 필수 확인

실제 GitHub Pages 배포 후 다음은 사용자가 한 번 확인해야 합니다.

1. QUICK Scenario 실행 완료
2. QUICK Original 무신호 판정
3. 예측 CSV·JSON·HTML 다운로드
4. 모바일 Safari·Chrome에서 QUICK 실행
5. CDN 차단 환경에서 오류 카드의 단계·URL 표시

위 항목은 현재 검수 환경의 네트워크·브라우저 정책 때문에 배포 사이트에서 최종 확인이 필요합니다.
