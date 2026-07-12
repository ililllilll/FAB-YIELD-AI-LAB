# GitHub 업로드 가이드

이 ZIP은 기존 WM811K 저장소에 넣지 않고 **새 GitHub 저장소**에 업로드합니다.

## 1. 새 저장소 만들기

1. GitHub에 로그인합니다.
2. 오른쪽 위 `+` → `New repository`를 누릅니다.
3. Repository name 예시: `FAB-YIELD-AI-LAB`
4. 공개 배포하려면 `Public`을 선택합니다.
5. `Add a README file`, `.gitignore`, license 자동 추가는 체크하지 않는 편이 가장 단순합니다. ZIP 안에 README가 이미 있습니다.
6. `Create repository`를 누릅니다.

## 2. ZIP 내용물 업로드

1. 최종 ZIP을 컴퓨터에서 압축 해제합니다.
2. 압축을 풀었을 때 바로 보이는 `index.html`, `.nojekyll`, `README.md`, `assets`, `workers`, `python`, `data` 등을 확인합니다.
3. 새 저장소 화면에서 `uploading an existing file` 또는 `Add file` → `Upload files`를 누릅니다.
4. **ZIP 파일 자체가 아니라 압축을 풀어 나온 내용물 전체**를 업로드 영역으로 끌어놓습니다.
5. 업로드 목록에서 `index.html`이 저장소 최상단(root)에 있는지 확인합니다. 한 단계 바깥 폴더째 올리면 안 됩니다.
6. 아래 `Commit changes`를 누릅니다.

이 프로젝트는 파일 수가 100개보다 훨씬 적고 모든 개별 파일이 100 MB 미만이므로 웹 업로드 제한에 맞습니다. 가장 큰 파일은 약 15 MB의 `data/yield_lab_250k.npz`입니다.

## 3. GitHub Pages 켜기

1. 저장소 상단 `Settings`를 누릅니다.
2. 왼쪽 메뉴에서 `Pages`를 누릅니다.
3. `Build and deployment` → `Source`를 `Deploy from a branch`로 둡니다.
4. Branch는 `main`, folder는 `/(root)`를 선택합니다.
5. `Save`를 누릅니다.
6. 배포가 끝나면 보통 아래 주소가 생깁니다.

```text
https://사용자이름.github.io/FAB-YIELD-AI-LAB/
```

첫 배포는 수 분 걸릴 수 있습니다. 저장소의 `Actions` 탭에서 `pages build and deployment`가 초록색으로 완료됐는지 확인할 수 있습니다.

## 4. 업로드 후 필수 확인

1. 첫 화면과 다섯 메뉴가 모두 열리는지 확인
2. `01 데이터 품질 감사` 실행
3. `02 수율 AI 실습`에서 Scenario + Extra Trees + QUICK + 시간 분할 실행
4. Worker 진행률이 올라가고 결과가 표시되는지 확인
5. Original 모드 QUICK에서 기준선 수준 판정이 나오는지 확인
6. `03`의 차트, case 선택, commonality 확인
7. `04` slider 변경과 penalty score 확인
8. JSON, CSV, HTML 보고서 다운로드 확인
9. 휴대폰에서 글자·버튼·차트가 겹치지 않는지 확인

## 5. 자주 생기는 문제

### 404 또는 빈 화면

`index.html`이 저장소 root가 아니라 `FAB-YIELD-AI-LAB/index.html`처럼 폴더 안에 들어갔을 가능성이 큽니다. 압축을 푼 내용물 자체를 root에 다시 업로드하세요.

### Worker 또는 data 404

`workers/`, `python/`, `data/`, `assets/` 폴더 중 일부가 빠졌거나 대소문자가 달라진 경우입니다. ZIP의 전체 내용을 같은 구조로 업로드하세요.

### Pyodide CDN 실패

학교·회사 네트워크가 CDN을 막거나 인터넷이 불안정할 수 있습니다. 오류 카드의 실패 단계, 요청 URL, 원본 오류를 확인하고 다른 네트워크 또는 시크릿 창에서 재시도하세요.

### 이전 화면이 계속 보임

GitHub Pages 배포가 끝난 뒤 `Ctrl + F5`를 누르거나 시크릿 창에서 확인합니다. 여러 파일을 수정했다면 일부만 올리지 말고 ZIP 구조 전체를 같은 버전으로 교체하는 것이 안전합니다.

