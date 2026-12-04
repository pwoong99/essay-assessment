# 서·논술형 평가 보조 시스템 (Firebase 판)

만든이: 푸르이든 · 버전은 `functions/legacy/Server.gs` 의 `APP_INFO`

## 구성

| 경로 | 내용 |
|---|---|
| `public/` | 화면 (Firebase Hosting). `app.js` 가 화면 전체, `js/boot.js` 가 로그인·서버 연결 |
| `functions/index.js` | 서버 입구 `api` 하나. 로그인 계정이 얽힌 기능(교사·학생 계정, 기존 자료 가져오기)을 처리 |
| `functions/legacy/` | 앱스스크립트 시절 서버 코드(`Server.gs`, `Gemini.gs`)를 그대로 돌리고, `overrides.js` 가 시트 대신 Firestore 를 쓰게 바꿈 |
| `firestore.rules` | 화면에서 Firestore 직접 접근을 전부 막음 (모든 자료는 서버가 권한 확인 후 처리) |
| `legacy-export/내보내기.gs` | 예전 앱스스크립트 프로젝트에 붙여 넣어 자료를 JSON 으로 내보내는 파일 |
| `functions/test/` | 가짜 Firestore 로 서버 전체 흐름 시험 (`node test/run.js`) |

## 배포

`main` 에 올리면 GitHub Actions 가 Firebase 에 자동 배포합니다.
필요한 비밀값은 `FIREBASE_SERVICE_ACCOUNT` (서비스 계정 JSON) 하나입니다.
프로젝트 ID 와 웹 앱 연결값은 배포할 때 자동으로 채웁니다.

준비 (Firebase 콘솔, 한 번만): Blaze 요금제, Authentication → 이메일/비밀번호 사용.

## 로그인

- 선생님: 아이디 + 비밀번호 (관리자가 계정을 만들고, 첫 로그인 때 비밀번호를 바꿈)
- 학생: 학급 · 번호 · 이름 · 비밀번호 (처음은 학년반번호, 예: 6-3 1번 → 6301). 이름까지 맞아야 로그인됨
- 여러 번 틀리면 Firebase 가 잠시 막음. 탭을 닫으면 로그아웃

## 기존 자료 옮기기

1. 예전 앱스스크립트 편집기에 `legacy-export/내보내기.gs` 를 새 파일로 붙여 넣고 `exportForFirebase` 실행
2. 드라이브에 생긴 `서논술형_내보내기.json` 을 내려받기
3. 새 앱 → 관리자 → 설정 → [기존 자료 가져오기]
