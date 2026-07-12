# CHANGELOG v1.2.0 FINAL

## 모델 평가

- 분류 다수 class를 테스트 label이 아닌 학습 `c_train`에서 결정
- 결과에 `majority_source=training_labels_only`, 학습 positive rate 기록
- 테스트 positive rate는 평가와 PR-AUC 기준선에만 사용

## 실행 규모

- FULL 삭제
- STANDARD: 35,000 / 25,000, 40 trees, depth 14
- ADVANCED: 50,000 / 30,000, 48 trees, depth 16
- 완료되지 않은 초기 고부하 ADVANCED 후보 폐기

## 모바일·상태 관리

- 820px 이하 QUICK 기본 선택
- ADVANCED 데스크톱 권장 경고
- 최초·실행 중·실패·중단·초기화 상태에서 다운로드 비활성
- 완전한 결과 수신 후 다운로드 활성

## Feature 설명

- Fab_ID, Equipment_ID, Production_Line을 범주 코드로 명시
- Downtime_Minutes, Remaining_Equipment_Life를 생성 시점 확인 필요 feature로 명시

## 검수

- QUICK Original 실제 엔진 실행
- QUICK Scenario 실제 엔진 실행
- ADVANCED Scenario 실제 엔진 실행
- 실제 CSV·JSON·self-contained HTML 생성
- Original/Scenario 용어 및 보고서 테스트
- 375px, 430px, 1440px Chromium 정적 렌더
- GitHub Pages 하위 경로 URL 테스트
