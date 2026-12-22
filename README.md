# 🃏 BLUFF CLUB — 5종 고도파민 심리전 웹 아케이드

> **VIP MIND-GAME LOUNGE · 100% VIRTUAL CHIPS**
> 읽고, 속이고, 챙겨라. 100% **가상 칩**으로만 즐기는 올인원 심리전 아케이드 (실제 돈 거래 없음).

**라이브:** https://singmingee.github.io/bluff-club/ (GitHub Pages · 정적 호스팅, 빌드 불필요)

---

## 🎮 5종 게임 (스마트 AI 상대 + ⚡ 바로 플레이)

| # | 게임 | 한 줄 소개 |
|---|------|-----------|
| 01 | **🎲 LIAR'S DICE** 라이어스 다이스 | 2–4인. 컵 아래 숨긴 주사위 5개, `(개수 × 눈)` 입찰 → **LIAR! 거짓말!** 외치면 컵이 하나씩 뒤집히며 판정. |
| 02 | **💣 HI-LO RUSH** 하이로우 러시 | 카드를 보고 `HIGH / LOW` 추측 → `×1.2 → ×2.4 → ×5.0 → ×12.0+` 배수. 원할 때 `CASH OUT` 정산 아니면 버스트. |
| 03 | **🪙 INDIAN POKER** 인디언 포커 | 상대 이마에 붙은 카드는 보이는데 내 카드는 `?`. `BET/RAISE · CALL · FOLD`, **10을 들고 FOLD하면 페널티**. |
| 04 | **⚡ BUCKSHOT ROULETTE** 벅샷 룰렛 | 실탄/공탄 구성이 공개된 탄창. `상대 쏘기 / 나 쏘기`(공탄이면 한 턴 더!) + 도구 4종(돋보기·맥주·수갑·톱). |
| 05 | **🎰 RUSSIAN ROULETTE** 러시안 룰렛 | 6연발 탄창에 LIVE 1–3발. `PULL`로 배수를 쌓고 `CASH OUT`으로 정산(정직한 기대값 ×0.99 곡선). |

모든 게임 안에 **`?` HOW TO PLAY** 모달(목표 → 4단계 → 특수 규칙 → 한 줄 요약)이 있습니다.

## 🛋️ 공용 라운지

- **로비**: 실시간 칩 잔액·연승·최고 배수, **일일 보너스(+2,500, KST 하루 1회)**, 파산 시 **구제금(+3,000, 잔액 200 미만)**, 닉네임 편집, **리더보드**(하우스 AI 5인 + 나), **최근 기록**(40판).
- **VIP SHOP (`#/shop`)**: 벨벳 펠트 4종 · 카드백 4종 · 주사위/실린더 3종 · 칭호 5종. 구매·장착 즉시 헤더/게임 스킨에 반영, 계정에 저장.
- **VIP ACCESS 계정**: 닉네임 + PIN 로그인/회원가입(게스트 즉시 플레이 가능). 비밀번호는 **salt + SHA-256 해시**로만 저장, 새로고침해도 자동 로그인, 계정별 칩/상점/리더보드 분리.
- **MULTI 친구 방 (`#/multi`)**: 실시간 멀티 (아래 참고).
- **Web Audio 신스 SFX**: 칩 소리·카드 플립·주사위/컵 쿵·샷건 클릭/BOOM·승리 팡파레, 헤더 🔊 음소거.
- **juice**: 히트스톱·스크린 셰이크·파티클 버스트·코인 스프레이·카운트업·플래시.

## 🛡️ 운영자(ADMIN) 계정

- 회원가입 아이디가 **`Singmingee`**(대소문자 무관)이면 운영자로 인식됩니다 → 헤더에 👑 + `ADMIN` 배지, 로비에 **OPERATOR PANEL**(+1,000 / +10,000 / +100,000 칩 지급).
- 운영자 기능은 다른 계정·게스트에게는 **완전히 숨겨져** 렌더링되지 않습니다.

## 🌐 실시간 친구 멀티 (2–6인 · 호스트 권한형)

- **방 생성 → 코드 공유 or 초대 링크(`?room=CODE`) 복사 → 친구 입장 → READY → 게임 시작**.
- 라이어스 다이스(2–4인, 빈 자리 AI 봇 채움) · 인디언 포커(2–4인) · 벅샷 룰렛(1v1) · **HI-LO LIVE / RUSSIAN ROULETTE LIVE**(2–6인 서바이벌).
- **호스트가 판정 엔진**: 비밀 정보(주사위·상대 카드·탄창 순서)는 각 플레이어의 `/priv/{CODE}/{PID}`에만 기록되고, 공개 상태에는 누출되지 않습니다.
- **전송 계층 자동 선택**:
  1. **Firebase Realtime Database** (기본 `https://card-game-e5dc6-default-rtdb.firebaseio.com/bluffClub`) — 서로 다른 기기/네트워크용. 페이지 로드 시 `window.BLUFF_CLUB_FIREBASE_URL`로 다른 RTDB 루트를 지정할 수 있습니다.
  2. 연결이 안 되면 자동으로 **BroadcastChannel 로컬 폴백** (같은 브라우저 탭끼리). `?net=local` 로 강제할 수도 있습니다.
- 칩 정산은 각 클라이언트가 자기 칩에서 앤티를 차감하고, 승자가 팟을 수령하는 명예제이며 `sessionStorage` 키로 중복 정산을 막습니다(친구끼리 즐기는 용도).

## 📁 구조

```
index.html
assets/favicon.svg
css/base.css          # 토큰·리셋·상단바·칭호/링·반응형
css/components.css    # 버튼·모달·규칙·토스트·FX·셋업·오버레이·주사위·카드·탄피
css/games.css         # 로비·상점·5종 게임·멀티 로비·멀티 게임·반응형
js/main.js            # 라우터 · 상단바 · 코스메틱 적용 · QA 훅
js/games-config.js    # 게임 메타(제목·아이콘·기록 문구)
js/core/util.js       # $, esc, fmt, createScope(취소 가능 대기), 주사위 HTML …
js/core/icons.js      # 인라인 SVG 아이콘 세트(이모지 의존 없음)
js/core/audio.js      # Web Audio 신스 SFX 싱글턴
js/core/fx.js         # 파티클 캔버스 · 플로팅 텍스트 · 플래시 · 셰이크 · 히트스톱
js/core/shop.js       # 상점 카탈로그 · 정규화 · 칭호 조회
js/core/storage.js    # 계정/세션/게스트 저장소 · salt+SHA-256 PIN · (선택) Firebase 동기화 훅
js/core/state.js      # 프로필 · 칩 · 연승 · 일일/구제금 · 상점 구매/장착 · 통계
js/core/leaderboard.js# 하우스 AI 행 + 어댑터(로컬/확장)
js/core/ui.js         # 5종 게임 HOW TO PLAY 데이터 · 모달 · 토스트 · 확인창
js/core/cards.js      # 52장 덱 · 카드 렌더·플립
js/games/             # liars-dice · hi-lo · indian-poker · buckshot · russian-roulette (솔로+AI)
js/multi/net.js       # Net 전송 계층(Firebase RTDB / BroadcastChannel)
js/multi/common.js    # 멀티 헤더 · 앤티 · 정산 가드 · 나가기 확인
js/multi/lobby.js     # 멀티 입장/방 로비(좌석·초대링크·READY·시작)
js/multi/mp-liars-dice.js · mp-indian-poker.js · mp-buckshot.js · mp-live.js(하이로·러시안)
js/views/             # lobby · auth(로그인/계정 모달) · shop
tests/e2e_solo.py     # Playwright: 인증/상점/운영자 + 5종 솔로 게임 & 2개 뷰포트 레이아웃
tests/e2e_multi.py    # Playwright: 2탭 실시간 멀티 6종(Firebase 방 5종 + 로컬 폴백)
tests/results/*.log   # 최종 실행 로그 (ALL … PASSED)
screenshots/1024x768  # 31장 · iPad 가로 뷰포트
screenshots/390x844   # 27장 · iPhone 뷰포트
```

## ▶️ 로컬 실행

```bash
cd bluff-club
python3 -m http.server 8080     # → http://localhost:8080
```

## 🧪 QA 훅 & 자동 테스트

- 브라우저 콘솔에서 `window.__BLUFF_QA__.speed = 0.2` (대기 시간 배율), `window.__bluff.getView().debug()` (현재 뷰 상태), `window.__bluff.state / net / go(...)`.
- 테스트는 파이썬 Playwright + Chromium:
  ```bash
  python3 tests/e2e_solo.py     # 약 3분: 인증·상점·운영자 + 솔로 5종 E2E (1024×768 / 390×844)
  python3 tests/e2e_multi.py    # 약 3분: 2탭 멀티 6종 (Firebase + ?net=local) / 개별 실행 e.g. `e2e_multi.py liars`
  ```
  `CHROME_PATH` 환경변수로 Chromium 실행 파일을 지정할 수 있으며, 로컬 정적 서버(`python3 -m http.server`)를 스크립트가 직접 띄웁니다.
- 확인 항목: 콘솔/페이지 에러 0, 가로 넘침 0(`scrollWidth ≤ innerWidth`), 게임 화면 세로 넘침 0, 칩·전적·상점·계정 영속성, 멀티 비밀정보 비노출(공개 state에 dice/shells/cards 없음), 승자·팟 정산 일치, 방 닫기 후 양쪽 클린 복귀.

## ⚠️ 안내

- 모든 칩·잠금·상점은 **가상 게임 요소**이며 실제 화폐·결제·환전이 없습니다.
- 계정은 이 브라우저(`localStorage`)에 저장되는 프렌즈용 로컬 인증입니다(서버 인증 아님).
- 외부 CDN·폰트·라이브러리 의존성 없음: 순수 HTML/CSS/ES 모듈로 즉시 로드됩니다.
