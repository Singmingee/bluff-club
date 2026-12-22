# 🃏 BLUFF CLUB — 5종 고도파민 심리전 웹 아케이드

> **VIP MIND-GAME LOUNGE · 100% VIRTUAL CHIPS**
> 읽고, 속이고, 챙겨라. 100% **가상 칩**으로만 즐기는 올인원 심리전 아케이드 (실제 돈 거래 없음).

**라이브:** https://singmingee.github.io/bluff-club/ (GitHub Pages · 정적 호스팅, 빌드 불필요) · **v1.1**

---

## 🎮 5종 게임 (스마트 AI 상대 + ⚡ 바로 플레이)

| # | 게임 | 한 줄 소개 |
|---|------|-----------|
| 01 | **🎡 GOLD WHEEL** 골드 휠 (LUCKY WHEEL) | 초대형 황동 캔버스 휠! `안전(LOW ×2) · 보통(MED ×10) · 극한(HIGH ×50)` 위험도 선택 → 틱… 틱… 멈출 때 배당 × 즉시 지급. 페그마다 포인터가 튕기고, ×50 골드 잭팟·니어미스 연출·최근 8판 기록! |
| 02 | **💣 HI-LO RUSH** 하이로우 러시 | 공개 카드를 보고 `HIGH / LOW / SAME`에 배팅 → 실시간 확률 %·정확한 배당 배수 표시, 맞히면 즉시 지급. `100 · 500 · 1,000 · 5,000 · 올인 · ×2 · ½` 베팅, 최근 8판 승패 기록. |
| 03 | **🪙 INDIAN POKER** 인디언 포커 | 상대 이마에 붙은 카드는 보이는데 내 카드는 `?`. `BET/RAISE · CALL · FOLD`, **10을 들고 FOLD하면 페널티**. |
| 04 | **⚡ BUCKSHOT ROULETTE** 벅샷 룰렛 | 3라운드 에스컬레이션! 탄창 구성 공개, `상대 쏘기 / 나 쏘기`(공포탄 자기 발사 = 추가 턴). **도구 8종**(돋보기·음료 캔·수갑·쇠톱·충전팩·반전기·예언폰·스틸칩, 최대 8칸)을 털어 라운드 3 클리어 → **DOUBLE OR NOTHING**(정산 or 상금 ×2 엔드리스). R3 HP 1~2칸은 **블랙아웃**(충전팩 회복 불가). |
| 05 | **🎰 RUSSIAN ROULETTE** 러시안 룰렛 | 2~4인 턴제 서바이벌: 사람 + AI 1~3명이 6칸 실린더를 돌아가며 방아쇠. `PULL`(철컥 생존 → 확률 상승·턴 넘김 / 탕 탈락) 또는 턴당 1회 `RE-SPIN`(실린더 리셋). 마지막 생존자가 팟 독식! |

모든 게임 안에 **`?` HOW TO PLAY** 모달(목표 → 단계 → 특수 규칙 → 한 줄 요약)이 있습니다.

## 🛋️ 공용 라운지 (v1.1)

- **홈 허브 (`#/lobby`)**: 히어로 잔액 바(CHIPS · STREAK · 콤팩트 일일 보너스 · 편집 가능한 프로필 칩)와 4개의 큰 허브 카드 — **대전(`#/play`) · 멀티플레이(`#/multi`) · 상점(`#/shop`) · 랭킹 · 기록(`#/rank`)**. 하단에는 실제 플레이어만 집계하는 리더보드가 상시 노출됩니다.
- **대전 선택 (`#/play`)**: 5종 게임을 큰 한국어 제목 + 영문 부제 + 태그 + 기록 + `플레이 / 바로 / 규칙` 버튼의 3+2 그리드로 선택.
- **닉네임 설정 & 편집**: 회원가입/로그인/게스트 모달에서 표시 닉네임(2~12자, 한글·영문·숫자, 금칙어·공백 가드, 추천 칩·랜덤)을 바로 설정. 헤더의 닉네임 필(pill) 또는 홈 프로필 칩을 누르면 언제든 1탭 편집, 헤더·홈·리더보드·최근 기록·멀티 좌석에 즉시 반영·계정별 저장.
- **일일 보너스**(+2,500, KST 하루 1회), 잔액 200 미만 시 **구제금**(+3,000).
- **VIP SHOP (`#/shop`)**: **오늘의 특가**(매일 00:00 KST 자동 교체, 1~2품목 20~35% OFF, 실시간 `HH:MM:SS` 카운트다운·취소선 원가·`-XX%` 배지) + 벨벳 펠트 4종 · 카드백 4종 · 주사위/실린더 3종 · 칭호 5종. 구매·장착 즉시 헤더/게임 스킨 반영, 계정 저장.
- **랭킹 · 기록 (`#/rank`)**: 내 순위·누적 손익·우승·플레이·최고 연승·최고 칩 + **실제 플레이어 리더보드**(테스트/봇 계정 제외, 친구 기록이 없으면 `아직 친구 기록이 없어요 — 첫 1위를 지켜 보세요!`) + 40판 최근 기록.
- **VIP ACCESS 계정**: 아이디 + PIN 로그인/회원가입(게스트 즉시 플레이, 기본 이름 `게스트`). 비밀번호는 **salt + SHA-256 해시**로만 저장, 새로고침해도 자동 로그인, 계정별 칩/상점/닉네임/기록 분리.
- **플레이 카드(트럼프)**: A~10은 실제 개수만큼의 핍 배열(아래쪽 핍 180° 회전), J/Q/K는 코트 엠블럼 — 하이로우·인디언 포커·멀티 카드 공통.
- **Web Audio 신스 SFX + 전역 버튼 클릭음**: 칩·카드 플립·휠 틱/잭팟 팡파레·샷건 클릭/BOOM·승리/패배 스팅어, 모든 버튼·탭·필 탭에 크리스프한 클릭(주요 CTA는 더 밝은 차임), 헤더 🔊 음소거.
- **게임 필**: 벅샷 HP 피격 이펙트(붉은 비네트·보드 흔들림·플로팅 `-1/-2!`·HP 핍 부서짐, 쇠톱 2배 피해는 화이트 플래시+강한 흔들림, 회복은 에메랄드 펄스), 아이템 상자 순차 개봉 연출, 발사 직전 텐션 비네트·총기 떨림, 딜러 도발 대사, 승/패 배너·연승 불꽃 글로우, 모든 결과 카드에 **`한 판 더!`**.

## 🌐 실시간 친구 멀티 (2–6인 · 호스트 권한형)

- **방 생성 → 코드 공유 or 초대 링크(`?room=CODE`) 복사 → 친구 입장 → READY → 게임 시작**.
- 인디언 포커(2–4인) · 벅샷 룰렛(1v1) · **HI-LO LIVE / RUSSIAN ROULETTE LIVE**(2–6인 서바이벌).
- **호스트가 판정 엔진**: 비밀 정보(상대 카드·탄창 순서·개인 상태)는 각 플레이어의 `/priv/{CODE}/{PID}`에만 기록되고 공개 상태에는 누출되지 않습니다.
- **전송 계층 자동 선택**:
  1. **Firebase Realtime Database** (기본 `https://card-game-e5dc6-default-rtdb.firebaseio.com/bluffClub`) — 서로 다른 기기/네트워크용. `window.BLUFF_CLUB_FIREBASE_URL`로 다른 RTDB 루트 지정 가능.
  2. 연결이 안 되면 자동으로 **BroadcastChannel 로컬 폴백** (같은 브라우저 탭끼리). `?net=local` 로 강제 가능.
- 리더보드도 Firebase `/bluffClub/leaderboard`와 동기화됩니다(로컬 계정 기록과 병합, 최신 `updatedAt` 우선).

## 📁 구조

```
index.html
assets/favicon.svg
css/base.css          # 토큰·리셋·상단바(닉네임 필)·반응형·가독성
css/components.css    # 버튼·모달(인증/닉네임/규칙)·토스트·FX·트럼프 핍/코트·카드·탄피
css/games.css         # 홈 허브·대전 선택·랭킹·상점 특가·5종 게임·멀티·반응형
js/main.js            # 라우터 · 상단바 · 전역 클릭 SFX · 코스메틱 · QA 훅
js/games-config.js    # 게임 메타(제목·아이콘·기록 문구)
js/core/util.js       # $, esc, fmt, createScope(취소 가능 대기), 셔플 …
js/core/icons.js      # 인라인 SVG 아이콘 세트(휠·캔·스왑·폰·칩 등)
js/core/audio.js      # Web Audio 신스 SFX 싱글턴 (+ uiClick 전역 틱)
js/core/fx.js         # 파티클 캔버스 · 플로팅 텍스트 · 플래시 · 셰이크 · 히트스톱 · 코인
js/core/shop.js       # 상점 카탈로그 · 오늘의 특가(결정적 KST 로테이션) · 실효가·카운트다운
js/core/storage.js    # 계정/세션/게스트 저장소 · salt+SHA-256 PIN · 닉네임 검증/마이그레이션
js/core/state.js      # 프로필 · 칩 · 연승 · 일일/구제금 · 상점 · 통계 · 기록
js/core/leaderboard.js# 실제 플레이어 리더보드(로컬+Firebase 동기화, 봇/테스터 필터)
js/core/notice.js     # 라운지 공지 배너(Firebase /bluffClub/notice + 로컬 폴백)
js/core/ui.js         # 5종 게임 HOW TO PLAY 데이터 · 모달 · 토스트 · 확인창
js/core/cards.js      # 52장 덱 · A~10 핍/코트 렌더 · 인디언 포커 카드
js/games/             # lucky-wheel · hi-lo · indian-poker · buckshot · russian-roulette (솔로+AI)
js/multi/net.js       # Net 전송 계층(Firebase RTDB / BroadcastChannel)
js/multi/common.js    # 멀티 헤더 · 앤티 · 정산 가드 · 나가기 확인
js/multi/lobby.js     # 멀티 입장/방 로비(좌석·초대링크·READY·시작)
js/multi/mp-indian-poker.js · mp-buckshot.js · mp-live.js(하이로·러시안)
js/views/             # lobby(홈 허브) · play(대전 선택) · rank · shop · auth · nickname · admin
tests/e2e_solo.py     # Playwright: 인증/닉네임/리더보드 + 5종 솔로 게임 & 2개 뷰포트 레이아웃
tests/e2e_multi.py    # Playwright: 2탭 실시간 멀티 5종(Firebase 방 4종 + 로컬 폴백)
tests/results/*.log   # 최종 실행 로그 (ALL … PASSED)
screenshots/1024x768  # iPad 가로 뷰포트 캡처
screenshots/390x844   # iPhone 뷰포트 캡처
```

## ▶️ 로컬 실행

```bash
cd bluff-club
python3 -m http.server 8080     # → http://localhost:8080
```

## 🧪 QA 훅 & 자동 테스트

- 브라우저 콘솔에서 `window.__BLUFF_QA__.speed = 0.2` (대기 시간 배율), `window.__BLUFF_QA__.noCloudPush = true / noCloudRank = true` (라이브 리더보드 오염 방지), `window.__bluff.getView().debug()` (현재 뷰 상태), `window.__bluff.state / net / go(...)`.
- 테스트는 파이썬 Playwright + Chromium:
  ```bash
  python3 tests/e2e_solo.py              # 인증·닉네임·리더보드 + 솔로 5종 E2E (1024×768 / 390×844)
  python3 tests/e2e_solo.py auth         # 인증/닉네임/리더보드/운영 파트만
  python3 tests/e2e_solo.py 1024x768     # 특정 뷰포트만
  python3 tests/e2e_multi.py             # 2탭 실시간 멀티 (Firebase + ?net=local) / 개별 e.g. `e2e_multi.py indian`
  ```
  `CHROME_PATH` 환경변수로 Chromium 실행 파일을 지정할 수 있으며, 로컬 정적 서버(`python3 -m http.server`)를 스크립트가 직접 띄웁니다.
- 확인 항목: 콘솔/페이지 에러 0, 가로 넘침 0(`scrollWidth ≤ innerWidth`), 게임 화면 세로 넘침 0, 칩·전적·상점·계정·닉네임 영속성, 멀티 비밀정보 비노출, 승자·팟 정산 일치, 방 닫기 후 양쪽 클린 복귀.

## 🆕 v2.5 (BUCKSHOT ROULETTE)

- **프로필 꾸미기**: 상단바 닉네임 탭 → 아바타(업로드 128×128 압축 / CC0 해골 10종), 한줄 상태, 칭호 테두리
- **상점 v2.5**: 3D 가면 7종 · 3D 샷건 모델 4종 · 카드 스킨 3종 추가, 가격 재밸런싱(한냐 1,200,000 상한)
- **3D 일일 출석 룰렛**(`#/roulette`): 하루 1회 · 3,000~60,000 칩 + 전 스킨 1회 1종 잭팟 + 룰렛 전용 한정 칭호 4종
- **미니게임 2종**(`#/minigames`): 하이로우(3D 트럼프 4테마) · 러시안 룰렛(Colt Python .357 + 내장 모션) — 합산 하루 30회
- **서약서 서명**(`#/play`): 직접 그리기 또는 이름 입력 → 필기 사인 애니메이션 → SIGNED 도장 → 입장
- **승리 돈가방**: R3 클리어 → 스포트라이트 → 닫힌 돈가방 클로즈업 → [클릭하여 열기] → 걸쇠 `찰칵` 실녹음 + 뚜껑 열림 → 정산
- **난이도/모드**: 쉬움 ×0.8 · 보통 ×1.0 · 어려움 ×1.5 · 하드코어 ×2.5(3단계 올클리어 해금) + ENDLESS 무한 모드(클리어마다 ×1.5)
- **멀티 3모드**: 일반(3R) / 빠른 대전(1R) / 연속 빠른 대전(전원 [다음 판 수락] 시 자동 다음 판) + [나가기 예약] + 👀 관전 모드
- **오디오**: 합성 오실레이터 0건 — 전부 CC0 실녹음 22종(`assets/sfx/`)으로 교체
- **자산 크레딧(v2.5 추가)**
  - 3D 모델: `roulette_wheel.glb`(Robilben, CC BY 4.0), `cash_briefcase.glb`(urbanmasque, CC BY 4.0), 가스마스크 4종·메탈릭/사무라이 오니·한냐 스컬, 샷건 4종(winchester_1887 / r870_police_magnum / benelli_m4 / tactical_pump), `colt_python_357.glb`, `playing_cards_52.glb`(4테마) — 각 원본 에셋 페이지의 CC BY / CC0 조건을 따름
  - 아바타: CC0 해골 10종(`assets/avatars/skull_01~10.webp`)
  - 효과음: CC0 실녹음 22종(`assets/sfx/*.mp3`, ffmpeg loudnorm I=-16 정규화)
  - 압축: 텍스처 WebP(1024/512, q82~85) + 경량 메시 감쇠(`tools/v25_build_assets.py`) — *환경에 gltf-transform 미설치로 동일 정책을 Python으로 구현*

## ⚠️ 안내

- 모든 칩·잠금·상점은 **가상 게임 요소**이며 실제 화폐·결제·환전이 없습니다.
- 계정은 이 브라우저(`localStorage`)에 저장되는 로컬 인증입니다(서버 인증 아님).
- 외부 CDN·폰트·라이브러리 의존성 없음: 순수 HTML/CSS/ES 모듈로 즉시 로드됩니다.
- 음료 캔은 무알코올 음료, 충전팩은 게임용 아이템입니다.
