# Play 출시 준비

채널은 Google Play 하나입니다. 앱 내부 자동 업데이트 코드가 없어 flavor를 나누지 않았습니다.

## 순서
1. 업로드 키 생성 → `.keystore/`에 두고 저장소 밖에 백업
2. `npm run android:play` → `android/app/build/outputs/bundle/release/app-release.aab`
   - PC 메모리가 모자라면: `gh workflow run ci.yml` → `gh run download <실행 번호> -n unsigned-bundle -D <새 폴더>` → `node scripts/sign-bundle.mjs <받은 aab> <서명한 aab>`. 서명 키는 이 PC에만 둔다.
3. 개인정보처리방침을 공개 URL에 게시(`docs/privacy.html` → https://jeiel85.github.io/pangnova/privacy.html)
4. Play Console에서 앱 만들기 — **이때 `com.jeiel85.pangnova`가 영구 확정됩니다**
5. 업로드용 서비스 계정에 이 앱의 출시 권한 부여
6. 아래 값과 `store/` 자료 입력
7. `play-publish` 스킬로 AAB 업로드(트랙 `alpha`(비공개 테스트))

## 콘솔 입력값
| 항목 | 값 |
|---|---|
| 앱 이름 / 기본 언어 | 팡노바: 한 방 연쇄 폭발 / 한국어(ko-KR), 추가 en-US |
| 유형 / 카테고리 / 가격 | 게임 / 아케이드 / 무료 |
| 광고 | 없음 |
| 앱 액세스 권한 | 모든 기능을 제한 없이 이용 가능 |
| 데이터 보안 | 수집·공유하는 데이터 없음(INTERNET 권한 자체가 없음) |
| 콘텐츠 등급 설문 | 게임. 사람·동물에 대한 폭력, 공포, 성적 내용, 욕설, 약물, 도박(모의 포함), 이용자 간 소통, 구매 모두 없음. 만화풍 공이 터지는 표현만 있음 |
| 타겟층 | 13세 이상 권장(13세 미만을 포함하면 가족 정책 심사가 추가됨) |
| 광고 ID | 사용 안 함 |
| 금융·건강·정부·뉴스 앱 | 해당 없음 |

## 자료
| 항목 | 파일 |
|---|---|
| 아이콘 512×512 | `store/icon-512.png` |
| 그래픽 이미지 1024×500 | `store/feature-ko.png`, `store/feature-en.png` |
| 휴대전화 1080×1920 7장(JPEG) | `store/screenshots/{ko,en}-phone/` |
| 태블릿(7·10인치) 1600×2560 7장(JPEG) | `store/screenshots/{ko,en}-tablet/` |
| 등록정보 글 | `store/listing/ko-KR.md`, `en-US.md` |
| 출시 노트 | `store/listing/notes-ko.txt`, `notes-en.txt` |
