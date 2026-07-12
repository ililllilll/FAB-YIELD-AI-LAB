# GITHUB UPLOAD GUIDE · v1.2.0 FINAL

## 1. 새 저장소 생성

GitHub에서 새 public repository를 만듭니다. 기존 WM811K 저장소와 별개로 만드는 것을 권장합니다.

예시 저장소명:

`FAB-YIELD-AI-LAB`

README나 `.gitignore`를 GitHub에서 미리 생성하지 않아도 됩니다.

## 2. ZIP 압축 해제

최종 ZIP을 컴퓨터에서 압축 해제합니다. GitHub에는 ZIP 파일 자체가 아니라 압축을 풀었을 때 나오는 파일과 폴더를 업로드합니다.

저장소 최상단에 다음이 바로 보여야 합니다.

```text
index.html
.nojekyll
README.md
assets/
workers/
python/
data/
scripts/
```

중간에 동일 이름의 상위 폴더가 한 번 더 들어가면 Pages 경로가 달라질 수 있습니다.

## 3. GitHub에 업로드

1. 저장소에서 **Add file → Upload files**
2. 압축을 푼 파일과 폴더를 드래그
3. 파일 수 제한 메시지가 뜨면 두 번으로 나눠 업로드
4. 첫 업로드 후 **Commit changes**
5. 다시 **Add file → Upload files**로 나머지 업로드

모든 개별 파일은 100 MiB 미만입니다. 가장 큰 파일도 약 14.55 MiB입니다.

## 4. GitHub Pages 설정

1. **Settings**
2. **Pages**
3. Build and deployment에서 **Deploy from a branch**
4. Branch: `main`
5. Folder: `/(root)`
6. **Save**

배포 주소 예시:

```text
https://사용자명.github.io/FAB-YIELD-AI-LAB/
```

## 5. 업로드 직후 파일 확인

다음 URL이 404가 아닌지 확인합니다.

```text
.../FAB-YIELD-AI-LAB/workers/yield-worker.mjs
.../FAB-YIELD-AI-LAB/python/yield_lab.py
.../FAB-YIELD-AI-LAB/data/yield_lab_250k.npz
.../FAB-YIELD-AI-LAB/data/yield_lab_causes.npz
```

## 6. 배포 후 기능 확인

1. 메인 화면과 메뉴 5개 이동
2. Scenario + Extra Trees + QUICK + 시간 분할 실행
3. 진행률과 runtime log 확인
4. 결과 생성 전 다운로드 버튼이 비활성인지 확인
5. 결과 생성 후 JSON·CSV·HTML 버튼이 활성화되는지 확인
6. Original QUICK 실행 후 기준선 수준 판정 확인
7. ADVANCED 선택 시 데스크톱 권장 경고 확인
8. 모바일에서 QUICK이 기본인지 확인
9. Original/Scenario 전환 시 혼동행렬과 분석 용어 확인

## 7. 오류가 발생할 때

### Worker 또는 data 404

파일 구조가 유지됐는지, 저장소 root에 `index.html`이 있는지 확인합니다.

### Pyodide CDN 실패

오류 카드에 표시된 실패 단계와 URL을 확인합니다. 학교·회사 네트워크가 CDN이나 WebAssembly를 차단할 수 있으므로 다른 네트워크 또는 시크릿 창에서 재시도합니다.

### 모바일에서 메모리 부족

QUICK을 사용합니다. ADVANCED는 데스크톱 권장입니다.

### 이전 버전이 보임

Ctrl+F5, 시크릿 창 또는 브라우저 캐시 삭제 후 재접속합니다.
