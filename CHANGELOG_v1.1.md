# CHANGELOG v1.1 · DATA TRUST FIX

## 데이터 출처·감사

- 원본 ZIP 무결성과 CSV 250,000행 × 45열을 직접 확인
- 전체 CSV 기반 `full_audit_summary.json` 생성
- 이전 불완전 원본 관련 설명과 파일 제거
- 원본 ZIP, CSV, NPZ SHA-256을 provenance에 기록
- 완전 행 중복, Wafer/Batch/Equipment ID 반복, Pass/Fail 평균 수율, 결과 변수 상관관계 추가

## Original/Scenario 분리

- Original: Pass/Fail, Pass군/Fail군, Fail 비율 사용
- Scenario: 정상/저수율, 저수율 비율 사용
- Original 개별 사례와 결과 payload에서 scenario penalty 제거
- 보고서와 JSON의 모드별 표현 분리

## Scenario 명칭

- 교육용 지배 항목을 `Scenario_Dominant_Penalty`로 명명
- 화면의 Pareto를 `가상 penalty Pareto`로 변경
- 실제 excursion 원인이나 root cause가 아니라는 설명 추가

## 검수

- 정적·NPZ·provenance 검수 통과
- QUICK Original 및 Scenario 엔진 실행 통과
- 모드 용어 함수 테스트 통과
- Original/Scenario JSON·HTML 보고서 테스트 통과
