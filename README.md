# 팡노바 (Pangnova)

딱 한 번 터치해 화면 가득한 공을 연쇄로 터뜨리는 세로형 원터치 아케이드 게임입니다. 광고·계정·네트워크 없이 완전 오프라인으로 동작합니다.

## 규칙
- 꾹 눌러 조준하고 손을 떼면 폭발합니다. 폭발에 닿은 공도 폭발합니다.
- 목표 수를 채우면 남은 공이 전부 터지고, 강화 카드 3장 중 하나를 고릅니다.
- 5스테이지마다 보스가 나옵니다. 실패하면 하트를 하나 잃고 같은 스테이지를 다시 합니다.
- 판이 끝나면 별가루를 받아 연구소에서 영구 강화를 삽니다.

## 구조 — MVC
규칙이 화면·소리와 섞이면 밸런스 시뮬레이션과 테스트를 할 수 없어서, 입력 → 규칙 → 표현이 한 방향으로 흐르는 MVC를 골랐습니다. 화면 상태가 몇 개뿐이라 MVVM·Clean Architecture의 바인딩·유스케이스 층은 두지 않았습니다.

| 위치 | 책임 |
|---|---|
| `src/game/` | **Model.** 규칙·밸런스 수치(`config.js`), 시뮬레이션(`sim.js`), 저장(`save.js`). DOM을 모르며 Node에서 그대로 테스트합니다. 결과는 `events` 배열로 알립니다. |
| `src/view/` | **View.** WebGL2 배치 렌더러(`gl.js`), 게임 화면·파티클(`scene.js`), HUD·메뉴(`hud.js`) |
| `src/app.js` | **Controller.** 입력, 화면 전환, 이벤트를 뷰·소리·진동으로 전달 |
| `src/platform/` | 소리 합성(WebAudio, 음원 파일 없음), 진동 |
| `android/` | Capacitor 셸. 전체 화면·서명 설정만 있습니다. |

## 명령
| 명령 | 하는 일 |
|---|---|
| `npm run dev` | 개발 서버(포트 8316) |
| `npm test` | 규칙·저장·번역 단위 테스트 |
| `npm run smoke` | 설치된 Chrome으로 실제 화면을 처음부터 끝까지 조작, `.balance/`에 캡처 |
| `npm run balance [판수] [casual\|skilled\|good]` | 봇으로 도달 스테이지 분포 측정 |
| `npm run assets` / `npm run shots -- ko phone` | 아이콘·그래픽 / 스토어 스크린샷 생성 |
| `npm run android:debug` | 디버그 APK |
| `npm run android:play` | Play용 서명 AAB (`.keystore/release-signing.properties` 필요) |

안드로이드 빌드에는 JDK 21이 필요합니다. 버전은 `package.json`의 `version` 한 곳만 올리면 됩니다(1.2.3 → versionCode 10203).

출시 절차와 스토어 입력값은 [docs/PLAY_RELEASE.md](docs/PLAY_RELEASE.md)에 있습니다.
