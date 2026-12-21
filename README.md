# 팜로그

실제 스마트팜 온실 데이터로 배우는 토마토 재배 체험 시뮬레이션 게임
2026 AOD 공공데이터 활용 앱 개발 경진대회 4조 (박서우, 최준원)

- 핵심 데이터: 경기도 파주시_스마트팜시설별환경센서데이터(파주 온실 두 동, 30분 간격)에서 **농촌진흥청 스마트팜 현장 농가 데이터(완숙토마토, 1시간 간격) 지역 대표 농가 4곳**(경기 광주·경남 사천·전북 김제·강원 철원)으로 바뀜 (12-15)
  - 사유: 창업 시뮬레이터는 "어느 지역에 어떻게 지으면 1년에 얼마 남는가"를 보여 줘야 해서 지역마다 실제 온실 기록이 필요한데, 파주는 한 지역·두 동뿐이라. 같은 1년(2023-07 ~ 2024-06)으로 맞춰 지역끼리 비교하고, 기상청 관측으로 검증·보정함 (자세히: `docs/시뮬레이션데이터/`)
- 기획서: `docs/팜로그기획서/`, 역할·일정: `docs/역할분담일정/`, 토마토 작형(작기) 기준과 근거: `docs/팜로그 작형 기준 및 근거/`
- 생육 로직 설명서(계산 규칙·예시·게임 설정값·데이터 확인 결과, v0.8(12-15): 고온 착과 하루 평균·열과 새 규칙·자동 적심, v0.9(12-18): 주 데이터 위치·광량 계수 정리): `docs/생육로직/`, 핵심만 모은 요약본(9쪽: 쓴 데이터·날씨와 선택의 영향·근거·남은 결정): `docs/생육로직요약/`
- 생육·병해충 로직 합치기 분석(v0.3, 12/9: 12/3 문제 7가지 점검, 새로 찾은 문제, 환경 → 생육·병해충 → 생육 설계, 오늘 할 일): `docs/로직합치기분석/`, 비교 시험 `scripts/pest/merge-sim.ts`(지금 applyWeek와 같은 방식)
- 예산·매출 계산 정리(카드·위기 선택 비용, 매출 식, 근거·쓴 데이터, 계산 예시, 약한 점 — hwpx·md): `docs/예산매출/`, 내용 파일 `scripts/hwpx/budget_content.py`, 자세한 근거 `docs/코드설명/08_예산_근거.txt`
- 시뮬레이션 데이터 정리(v2.0 창업 시뮬레이터 온실 기록을 파주 → 농촌진흥청 현장 농가 대표 4곳으로 바꾼 이유, 고른 기준, 전처리·빈 칸 처리, 기상청 검증·보정, 온실 구조 값 근거, v0.4(12-15): 엔진에 넣는 방법, v0.5(12-18): season.ts 연결·광량 0.45·쪽 정리, v0.6(12-21): 차광 스크린 — hwpx·md): `docs/시뮬레이션데이터/`, 내용 파일 `scripts/hwpx/simdata_content.py`
- 앱 아키텍처와 데이터 흐름(수집 → 정제 → 적재 → 활용, 시스템 구조, 한 주 계산 흐름, 데이터 구조·키, 데이터가 실제로 있는 곳, v0.5(12-15): 대표 농가 데이터 흐름, v0.6(12-18): 한 주 계산 환경 → 생육 → 병해충 — 발표자료 그림 재료): `docs/앱아키텍처/`. 창업 시뮬레이터 흐름도(12-15, 층 구조 다이어그램 3장: 서비스 흐름도·화면 흐름도·화면별 데이터·계산 구조도): `docs/앱아키텍처/서비스 흐름도.pptx` (이전 게임 흐름도는 `Archive/`, 데이터 아키텍처 그림은 생육 로직 수정·농가 데이터 연결 뒤 다시 그림)
- 팀 문서 hwpx를 내용 파일로 만드는 도구: `scripts/hwpx/` (`build_hwpx.py` + 문서별 `*_content.py`, Python 필요. 사용법은 `build_hwpx.py` 맨 위)
- 데이터 JSON·엔진 함수·타입 설명과 킥오프 결정 사항: `docs/코드설명/` (txt). 병해충 로직 설계: `docs/코드설명/06_병해충_로직_설계.txt`, 병해충 로직 요약본(hwpx·md): `docs/병해충로직요약/`, 실측값 비교 검증 계획(수확량·위기 피해·병해충): `docs/코드설명/07_로직_검증_계획.txt`
- 이전 주제(우리가족 건강백서) 코드는 `jun1ne/aod_family-health-book` 저장소에 보관되어 있습니다.

## 공모전 피드백 (작업 기준으로 참고)

결론: 주제와 타깃은 아주 좋다. 관건은 **양질의 데이터, 근거 있는 로직, 근거 있는 계산값**.

**공통 평가 기준**
- 앱 완성도보다 서비스 기획, 아키텍처 흐름, 데이터 흐름(수집 → 정제 → 적재 → 활용, 그에 따라 서비스가 어떻게 돌아가는지)을 가장 중요하게 봄
- 개방 데이터·API를 그냥 가져다 쓰지 말고 가치를 더할 것. 개방 데이터만으로 부족하면 가상 데이터로 앱에 먼저 반영해 보고 미개방 데이터를 요청하는 방향도 좋음
- 실시간 API를 매번 부르지 말고 주기를 정해 받아서 쌓아 두고 쓸 것
- 데이터를 어떻게 모았는지, 어떤 키·형식으로 맞췄는지 보여 줄 것. 설계 단계에서 DB 구조를 생각할 것
- 발표자료: 앱 흐름, 아키텍처 그림, 데이터가 흘러가는 구조, 체계적으로 진행한 과정과 공동개발 시행착오
- 완성도보다 킥이 되는 기능 하나. 미완성이어도 큰 틀이 잡혀 있으면 됨

**팜로그에 대한 평가**
- 좋은 점
  - 교육용 타깃이 명확함
  - 스마트팜은 요즘 관심이 큰 주제임
  - 입문자가 접하기 어려운 분야를 게임으로 풀어냄
  - 일반인도 대상이 됨 (예: 도심형 지식산업센터 스마트팜)
  - 파주 데이터를 억지로 쓴 것 같다는 우려에는, 다른 기관 데이터를 붙여 제안하는 것도 확장성이라 괜찮다고 함
  - "파일 데이터를 불러오는 구조·형식을 먼저 잡고, 필요한 데이터를 그 형식에 맞게 요청"하는 계획도 좋다고 함
- 보완할 점
  - 교육용이니 데이터가 양질이어야 함. 농촌진흥청의 농업기술·생육·스마트팜 데이터를 참고할 것
  - 게임 이후 실제에 적용하는 단계: 온도·습도를 사용자가 직접 설정하기, 실제 다른 농가의 수확량과 비교하기, 근거 있는 예산(선택지마다 드는 비용, 등급·양에 따른 수입액)

**작업할 때 적용**
- 게임 설정값을 새로 정하거나 바꿀 때는 근거(출처)를 먼저 찾고, 없으면 "게임 설정값"이라고 문서와 코드 주석에 밝힌다.
- 데이터를 새로 쓰면 수집 방법, 정제 방법, 키·형식(어느 JSON의 어떤 필드인지)을 README "데이터 형식"과 문서에 남긴다. 발표 때 데이터 흐름 그림의 재료가 된다.
- API는 앱에서 매번 부르지 않고 `data/` 스크립트로 받아 정제 JSON으로 쌓는 지금 구조를 유지한다.

## 실행

```powershell
npm install
Copy-Item .env.example .env   # 처음 한 번만. 데이터 스크립트를 돌릴 때만 값 채우기
npx expo start
```

휴대폰에 **Expo Go**를 설치하고 화면의 QR 코드를 찍으면 앱이 열립니다. (아이폰은 기본 카메라로 스캔)
컴퓨터와 휴대폰이 같은 와이파이에 있어야 하며, 안 열리면 `npx expo start --tunnel`.

패키지를 추가할 때는 `npm install` 대신 `npx expo install <패키지>`를 씁니다.

### 환경변수 (`.env`)

- 어떤 값이 필요한지는 `.env.example`에 적혀 있습니다. `.env`는 저장소에 올라가지 않으니 인증키는 팀원끼리 따로 전달합니다.
- 인증키(KAMIS 등)는 앱에 넣지 않고 `data/`의 정제 스크립트에서만 씁니다. 앱은 정제된 JSON만 읽습니다.

## 폴더 구조와 담당

| 폴더 | 내용 | 담당 |
|---|---|---|
| `data/` | 원본 데이터와 정제 스크립트 (파주 센서 CSV, KAMIS 시세 등) | 박서우 |
| `src/data/` | 앱이 읽는 정제된 주 단위 JSON과 불러오기(`index.ts`). 지금은 가짜 데이터(`sample-weeks.ts`)만 있음 | 박서우 |
| `src/engine/` | 게임 엔진: 생육 로직(`growth.ts`), 병해충 로직, 행동 카드 효과, 결과 계산. 화면 없는 TypeScript 함수만 | 생육 박서우 · 병해충 최준원 |
| `src/screens/` | 시작·플레이·이벤트·결과 화면, 게임 진행 상태 관리(`game-store.tsx`) | 최준원 |
| `src/sim/` | 창업 시뮬레이터: 설계별 투자비·지원금·회수 기간(`farm-plan.ts`), 지역(`regions.ts`, 12-15부터 농진청 대표 농가 4곳), 설정값으로 움직이는 내 온실(`greenhouse.ts`), 엔진을 한 주씩 돌리는 연결(`season.ts`), 진행 저장(`store.tsx`), 지원사업·임대형·교육 목록(`support-info.ts`). 엔진 파일은 고치지 않고 불러다 씀 | 최준원 |
| `src/screens/farm/` | 창업 시뮬레이터 화면(시작·설계·이번 주 설정·1주 재생·리포트·다음 단계)과 공통 부품(`ui.tsx`, 온실 그림 `greenhouse-art.tsx`, 내 토마토 `plant-card.tsx`), `inside/` 내 온실 들어가 보기(웹 3D) | 최준원 |
| `src/app/` | 화면 연결(화면 이동). 각 파일은 `src/screens/`의 화면을 불러오기만 함 | 최준원 |
| `src/components/`, `src/constants/` | 공통 부품·색상 | 최준원 (고칠 때 알리기) |
| `docs/` | 기획서, 역할·일정 문서 | 함께 |

## 데이터 형식 (엔진 ↔ 화면 약속)

자세한 타입은 `src/engine/types.ts`. 모양을 바꾸면 서로 바로 알리고 이 절도 고칩니다.

- 주 단위 데이터 `WeekData`: `{ week, startDate, temp[], humidity[], co2[], light[], filled?, event? }`
  - 배열은 30분 간격 값(한 주 336칸). 원본 CSV는 그대로 두고, 센서가 멈춰 비어 있던 칸은 정제 때 채움(`data/make-temp-weeks.mjs`의 `fillGaps`, 노션 7.4): 다시 켜진 직후 다음 칸과 네 값이 똑같은 칸도 빈 칸으로 보고, 2시간 미만은 앞뒤 직선, 2시간 이상은 직선 + 이웃 날 같은 시각의 모양, 6시간 넘는 정지는 `null`로 둠. 채운 칸 번호(0~335)는 `filled`. 2025년 작기 안에서는 단동 네 곳(5/28 13:30~16:00, 6/5 12:30~13:00, 9/30 18:30~19:00, 12/10 10:00~11:00·17:30)만 채웠고 연동은 빈 칸 없음. 단동 습도 100%는 그대로(그 기간 기상청 강수와 겹쳐 실제 고습). 광량 단위는 μmol/m²/s(파주 데이터 `schema.json` 기준, lux 아님 — 병해충은 흐린 날 판정에 상대값으로 씀)
  - `event`: 실제 기록에서 뽑은 위기 구간. 실제로 일어난 일만 담음 `{ id, kind('heat'|'cold'|'humid'|'dark'), title, source, detail }`. 여러 주에 걸친 위기는 걸친 주마다 같은 `id`
  - 파일은 온실 × 연도 × 작형 조합마다 하나: `src/data/{온실}_{연도}_{작형}.json` (예: `multi_2025_spring.json`, `single_2025_autumn.json`)
  - ⚠ 지금 있는 2025년 4개(연동·단동 × 봄 3/16부터 14주·가을 9/9부터 16주, 박서우 작기 기준 날짜)는 병해충 시험용 임시 파일: `npm run data:temp-weeks`(`data/make-temp-weeks.mjs`)가 파주 CSV를 잘라 센서 정지 칸만 채운 것(12/8). 위기 이벤트는 시험용으로 실측값에서 자동 추출(고온·저온·흐린 날 3일↑, 고습은 병해충이 맡아 뺌, 시작한 주에만 — 노션 7.4 나오면 교체). 정식 JSON이 나오면 바꿈. 없는 조합은 가짜 데이터(`sample-weeks.ts`)
- 위기 선택지 `EventChoice`: `{ id, label, summary, labor, cost, mitigation(0~1), effects, result, dex? }`
  - `effects`: 이 선택이 내는 환경 효과(`EffectId[]`, 예: `['vent', 'shade']`). 카드와 같은 효과는 한 번만 적용되고, 겹치는 카드는 `cardsCoveredBy(choice)`로 화면에서 비활성화
  - 주 데이터에 넣지 않고 엔진의 `EVENT_CHOICES` 표(`src/engine/event-choices.ts`)에 위기 종류별로 한 번만 씀
- 데이터 불러오기: `loadWeeks(settings) → WeekData[]` (`src/data/index.ts`)
- 엔진 함수 (12/9 로직 합치기 1단계: 생육 + 병해충 연결, 설계 `docs/로직합치기분석/`)
  - `createInitialState(weeks, settings) → GameState`: 새 판 시작 상태. 생육 상태(`growth`, 작기 달력·화방)와 같은 달력을 넣은 병해충 상태(`pest`)를 만듦
  - `GameState`: `{ week, budget, vitality, water, growth: GrowthState, diseaseRisk, pest: PestState, installed?, dex, log }` — `vitality`·`water`는 `growth`의 값을 화면용으로 옮긴 것. 예전 임시 값 `fruitSet`·성장 점수는 지움
  - `WeekLog`: `{ week, cards, event?: { id, kind, title, choiceId('none' = 대응 안 함) }, growth: GrowthWeekReport, pest?, money? }`
  - `getChoices(event) → EventChoice[]`: 그 주 위기의 선택지
  - `applyWeek(state, weekData, chosenCards, eventChoice?) → newState`: ① `adjustEnvironment`(실측 + 카드 + 위기 선택) → ② `assessPests`(같은 환경) → ③ `growWeek` (+ 예산 `weekMoney`). 병해충 피해는 결과 계산에서 생육 수확률에 곱함(화방 단위 연결은 2단계)
  - 예산(`src/engine/budget.ts`, 담당 최준원, 근거 `docs/코드설명/08_예산_근거.txt`): `applyWeek`의 5번째 인자 `WeekMoneyCtx`(`{ totalWeeks, harvestShare, harvestPct, qualityPct }`, `game-store.tsx`가 채움)가 있으면 `weekMoney`로 그 주 비용(설비 설치 몫·운영비·소모·난방(실측 온도)·기본 경영비)을 빼고 수확하는 주엔 매출을 더함. 설치한 설비는 `GameState.installed`(`'curtain'|'shade'|'fog'|'lighting'`), 그 주 장부 줄은 `WeekLog.money`(`{ group, label, detail, amount, kg?, liters? }[]`). 화면 금액은 `cardCost(id, installed)`·`choiceCost(choice, week, installed)`, 결과 장부는 `budgetReport`. 시작 운영자금 500만 원(`START_BUDGET`). 가격은 `src/data/price.json`(`npm run data:price`, KAMIS)
  - `adjustTemps(temps, cards, choice?)`: 그래프의 "내 선택" 선 (`actions.ts`, 기획서 6.3 기준)
  - `getAdvice(weekData)`: 멘토 박 농부 조언, `growthStage(week)`: 생육 단계 이름
  - `summarize(state) → GameSummary`: 수확률 = 생육 수확률 × (1 − 병해충 수확 감소), 상품 비율 = 생육 상품 비율 − 병해충 흠, **상품 수확률**(`premiumHarvestPct`) = 상품으로 거둔 양 ÷ 피해 없이 다 거뒀을 때 양 (`gameOutcome`, 생육 쪽은 `GrowthResult.premiumHarvestPct`). 원인 = 주마다 생육이 잃은 열매(고온·밤 고온·저온 기형과·열과, 위기 주는 위기 한 줄) + 활력이 낮아 작아진 열매(`sizeLossPct`, 물 부족 등) + 병해충별 피해 + 다 익지 못한 열매. 위기 대응 수 = 효과 있는 대응을 고른 위기 주. 예전 위기 고정 손실·`mitigation` 계산은 지움
  - 등급 `gradeGame(state)` (`grade.ts`, 12/9 결정): **내 상품 수확률만으로**, 모든 조합 같은 기준 `GAME_GRADE_CUTS` — S 75%↑ · A+ 68 · A 60 · B+ 52 · B 40 · C 그 아래 (게임 설정값, 화면에 보이는 정수 %로 판정, 2025년 4조합 시험: 단동 최선 78~80%). 예전 "기본 관리(물·곁순 번갈아) ~ 모범 대응 사이 위치" 방식은 뺌(생육 점검 `gradeGrowth`에만 남음). 점수 가중치(수확 0.7·상품 0.3)도 없앰. KAMIS 시세를 받으면 중품 가격을 더해 예상 매출로 넓힐 예정(보류)
  - 난이도 `difficultyStars(weeks, settings)` → ★1~3: 모범 대응(`GOOD_GAME_PLAN` = 날씨 추천 카드 + 추천 위기 선택 + 병·해충 위험이면 방제)의 상품 수확률 85%↑ ★, 70%↑ ★★, 그 아래 ★★★ (게임 설정값). 2025년: 연동 봄 ★, 연동 가을 ★★, 단동 봄·가을 ★★★. 시작 화면 작형 칸에 표시
  - "아무것도 안 했을 때"(`nothingGame`: 실측 그대로, 물·곁순 포함 카드·위기 대응 없음)는 난이도·비교 계산용으로 남아 있음. 결과 화면의 비교 칸은 12/9에 빼고 "이번 농사 수입"으로 바꿈(`result-compare.ts`는 지금 화면에서 안 씀)
  - 판 길이 = 작기 주 수(`calendar.totalWeeks`, 시작 화면과 같음). 주 데이터 파일이 더 길어도(연동 봄 14주 → 13주, 단동 가을 16주 → 15주) 수확이 끝난 주까지만 진행 (`game-store.tsx` `playWeeks`)
  - 병해충(`src/engine/pest.ts`, 담당 최준원, 12/9 박서우: 단동 피해 조정으로 병 방제 보호 `FUNGICIDE_PROTECT` 0.5 → 0.25 — 방제한 주 감염·잎 피해가 4분의 1만 쌓임): `applyWeek` 안에서 `assessPests`(생육과 같은 내 온실 온도·습도(`adjustEnvironment`, `envAdjusted`) + 실측 광량 + 카드)를 불러 `GameState.pest`(병해충 상태)·`diseaseRisk`(가장 높은 위험 점수)를 갱신하고, 주 끝 피해 상태를 `WeekLog.pest`(`{ leafPct, plantPct, outbreaks }`)에 남김. 피해는 잎 피해율·병든 포기·열매 썩음이 쌓여 덜 자라는 방식이고, `summarize`가 `pestDamageSummary`·`pestLossCauses`로 수확률·상품 비율에서 빼고 원인 목록에 `kind: 'pest'`로 병해충마다 한 줄씩 넣음. 할 일 카드 "해충 방제(살충제)"(`pestControl`)·"병 방제(살균제)"(`fungicide`)는 병해충 계산에만 쓰이고, "곁순·아랫잎 따기"(`prune`)는 병든 잎을 걷어 내는 효과도 있음(12-08). 새 판을 시작할 때 `createPestState(startDate, computeCalendar(...))`로 생육 달력을 넣어 열매 썩음·균핵병 기간을 화방 날짜로 정함(`game-store.tsx`). 설계(현재 규칙): `docs/코드설명/06_병해충_로직_설계.txt`, 조사 기록: `05_병해충_로직_근거.txt`, 시험: `npm run test:pest`·`scripts/pest/`
- 생육 로직 `src/engine/growth.ts` + 카드 효과 `src/engine/actions.ts` (설명서 `docs/생육로직/`, 12/9 로직 합치기 때 `applyWeek`·`summarize`에 연결)
  - `createGrowth(weeks, settings) → GrowthState`: 실측 온도로 작기 달력(화방 개화·적심·수확 날짜, 작기 주 수 `calendar.totalWeeks`)을 계산하고 화방 4개(`TRUSS_COUNT`, 4화방 적심)·활력·수분·곁순 상태를 만듦. 날짜는 실측 고정이라 내 선택으로 바뀌지 않음
    - 화방 속도 `trussRate`는 농촌진흥청 스마트팜 현장 농가 데이터(완숙토마토 2022~2024)로 맞춘 식 `0.1105 + 0.0067 × (기온 − 20)`(20°C 초과는 20°C). 익는 일수는 Adams 등(2001) 그대로(같은 데이터로 확인). 2025년 수확 종료: 연동 봄 6/13·가을 12/28, 단동 봄 6/19·가을 12/20
  - `growWeek(growth, weekData, cards?, choice?) → { growth, report }`: 고른 카드(와 위기 선택)를 더한 환경과 물 주기·곁순 따기로 화방별 착과율·기형과·열과·빛 부족과 활력을 바꿈. `report`는 판정 시간·수분·생육 사건·원인별 잃은 열매
    - 고온 착과(12-15 바꿈): 꽃 핀 뒤 7일 하루 평균 온도의 평균이 25℃ 이하면 피해 없음, 29℃면 열매 수 90% 감소, 사이는 직선(착과율 최저 0.2, Peet 등 1998 생육상 실험 — 실제 온실보다 세게 나올 수 있음). 기간 마지막 날 판정. 예전 "낮 30℃↑ 1시간 −0.8%p · 밤 20℃↑ −0.2%p"(크기는 게임 설정값)는 뺌 — 밤 고온(`warmNightLoss`)은 이제 늘 0. 30℃↑ 시간은 활력·보고에만 씀
    - 열과(12-15 바꿈): 익을 무렵(수확 14일 전부터) "열과 날"(하루 온도차 낮 최고 − 밤 최저 15℃ 이상 + 낮 습도 70% 이상 4시간 이상)마다 3%, 마른 상태(수분 30 미만)에서 물을 주면 10%, 흙이 너무 젖어 있으면 두 배(최대 30%). 수치는 게임 설정값, `report.crackDays`. 예전 "낮 습도 70% 이상 시간마다"는 늘 습한 겨울 온실에서 1년 내내 최대치가 돼 바꿈
  - `adjustEnvironment({ temp, humidity, light }, cards, choice?)`: 실측 + 카드 효과 = 내 온실 환경. 카드마다 득실이 있음(차광은 빛 절반, 보온 커튼은 밤 온도 ↑·공기 습도 그대로(결로 위험↓는 병해충 쪽 판정), 난방은 데운 만큼 습도 ↓ 등). 생육과 병해충이 같은 이 값을 씀(`assessPests`는 `envAdjusted`, 위기 선택의 보온 커튼도 결로 판정에 넣음). 그래프용 `adjustTemps`는 이 함수의 온도
  - `basicCareCards(week)`: 물 주기·곁순 따기 번갈아 — 모범 대응의 물·곁순 순서와 생육 점검에만 씀 (12/9부터 비교 기준 아님)
  - `cardSlots(week)`: 한 주에 고를 수 있는 할 일 카드 수 — 항상 2장. 위기 주는 위기 대응 선택이 1장 더해짐(12-09, 예전엔 위기 주 할 일 카드 3장)
  - `suggestCards(week, choice?)`: 그 주 날씨를 보고 추천하는 카드 (모범 대응, 멘토 조언용)
  - `gradeGrowth(result, weeks, settings)`: 생육만 보는 점검용 등급(기본 관리~모범 대응 사이 위치, `npm run check:growth`). 게임 등급은 `gradeGame`
  - 작물 상태(활력·수분·착과)는 `GrowthState`(`GameState.growth`)가 기준 (12/9 합치기 때 `applyWeek` 임시 계산을 생육 로직으로 바꿈)
  - 화면 표시: 근거 있는 값만 숫자로, 게임 설정값은 ↑/↓·많이/조금으로 (설명서 5.6)
  - `growthResult(growth) → GrowthResult`: 수확률(kg 기준)·상품 비율·포기당 수확량(kg)·원인별 잃은 열매
  - `growthStageOfWeek(calendar, week)`: 생육 단계 이름 (정식·뿌리 내리기 / 개화·착과기 / 열매 키우기 / 수확기)
  - 효과 크기는 게임 설정값 `GROWTH_RULES`·`ACTION_RULES`에 모아 둠. `npm run check:growth`(`scripts/check-growth.mts`)로 2025년 4조합의 달력이 기대 날짜와 같은지, 관리 방식별 결과·등급을 확인
- 시작 조건 `GameSettings`: `{ greenhouse: 'multi'(연동) | 'single'(단동), season: 'spring'(봄재배, 반촉성 3/16 정식) | 'autumn'(가을재배, 억제 9/9 정식 — 12/2 'forcing'에서 바꿈), year }` (2025년 고정)
- 지역 날씨 `src/data/weather/{지역}.json` (12-15부터 창업 시뮬레이터에서 안 씀 — 바깥 날씨도 아래 농가 기록을 씀, 담당 최준원): `npm run data:weather`(`scripts/weather/make-weather.mjs`)가 기상청 지상(ASOS) 시간자료 CSV를 정리해 만듦
  - `{ id, name, station, source, series: { '2025_spring' | '2025_autumn': { start, temp[], humidity[], solar[] } } }` — 작기 시작일부터 112일(2,688시간)의 1시간 값. 빈 시간은 앞뒤 값으로 채움. 일사 단위 MJ/㎡
  - 파주(99)만 있음
  - 내 온실 온도: 고른 지역 농가 기록으로 만든 주 단위 `WeekData`(아래 `buildWeeks`)를 기준으로 설정값을 적용(`simulateWeek`). 난방은 설정 온도 아래로 내려가면 켜지고 그 칸 온도를 설정 온도로 맞춤. 난방비 = 열손실(피복 열관류율 × 면적 × 1.4 × (설정 − 바깥)) × (커튼 0.4) ÷ 히트펌프 COP 3 × 65.9원/kWh. 낮에 환기 설정을 넘으면 넘은 만큼의 40%만 남김(게임 설정값). 보온커튼은 밤에 바깥이 10℃ 아래일 때만 닫힘. 관수량은 습도를 적게 −5%p · 많이 +5%p 바꿈(게임 설정값)
- 대표 농가 1시간 데이터 `src/data/farms/{gwangju|sacheon|gimje|cheorwon}.json` (창업 시뮬레이터 지역 4곳, 담당 박서우, 12-14): `npm run data:farms`(`data/make-rda-farms.mjs`)가 농촌진흥청 스마트팜 현장 농가 데이터(완숙토마토) 환경 CSV에서 대표 농가 줄만 뽑아 만듦. 불러오기·타입은 `src/data/farms.ts`(`FARM_DATA`, `FarmData`)
  - 창업 시뮬레이터 연결(12-15, 12-18 정리): 설계 화면에서 지역(`src/sim/regions.ts` `REGIONS` = 4곳)과 작기(`plan.season` = 그 농가 `crops[]` 번호 '0'·'1' — 광주 하반기·상반기, 사천·김제 장기재배, 철원 봄~가을, `cropOf`)를 고르면 `src/sim/season.ts` `seasonData`(`buildWeeks`)가 그 작기 기록을 정식일 0시부터 7일씩 자른 `WeekData[]`와 같은 시각부터의 1시간 바깥 기온·일사(`weather`)를 만듦(예전 파주 `loadWeeks`는 이전 게임 화면만). (PR #18의 `src/data/farm-season.ts`도 같은 일을 했지만 12-18 합칠 때 main의 `season.ts` 연결을 쓰기로 해서 지움)
    - 엔진은 아직 30분 칸(한 주 336칸) 기준이라 1시간 값을 30분 두 칸에 그대로 넣음(판정 시간·평균이 원본과 같음). 생육 로직을 1시간 기준으로 다시 만들 때 뺌
    - 단동은 농가 기록(모두 연동)에 `house.ts` `singleSpanAdjust`(낮 +0.75·밤 −0.75℃, 습도 −4%p)를 적용(`src/sim/greenhouse.ts` `simulateWeek`)
    - 빛 `light`: 온실 안 광량 기록이 없어 바깥 일사로 추정 — 일사(W/㎡) × 0.45 × 4.57 × 피복 투과율 0.7(게임 설정값, `season.ts` `solarToPpfd`) = μmol/㎡/s. 생육 빛 부족 기준 `lowLightDli`(파주 센서 기준 1)에는 거의 안 걸림 → 생육 로직 수정 때 함께 정함
    - 엔진 시작 조건 `settingsOf(plan)`: 정식일 = 농가 정식일, 작기 상한 `GameSettings.capDate` = 기록 마지막 날(새 선택 필드, 없으면 예전처럼 7/31·12/31), `year`·`season`은 정식일에서(1~6월 정식 spring), 자동 적심 `GameSettings.autoTopping: true`
    - 자동 적심(12-15, `growth.ts` `computeCalendar`): 4화방 고정 대신 온도대로 계속 피는 화방 중 기록 끝 7일(`TOPPING_MARGIN_DAYS`, 게임 설정값) 전까지 다 익는 화방까지 키움. 화방 수는 `CropCalendar.trussCount`(없으면 4 — 예전 판). 실제 농가 화방 기록(2.생육 `화방번호`)과 비교: 계산 7·9·29·28·20 vs 실제 6·9·26·33·19화방(광주 하반기·상반기·사천·김제·철원). 판 길이: 광주 18·23주, 철원 34주, 사천 46주, 김제 48주. 이전 게임(파주 4조합)은 그대로 4화방
    - 확인: `npm run check:farm`(`scripts/sim/farm-check.ts`) — 지역 × 작형 × 연동·단동마다 기본 설정값으로 한 판을 돌려 주 수·빈 칸·작기 달력·난방비·수확률을 봄. ⚠ 피해 판정은 아직 파주 기준이라 7~8월 정식(광주 하반기·사천·김제)은 여름 고온 판정으로 수확률이 4~12%로 낮음 → 생육 로직 수정에서 고칠 것
  - `{ id, name, source, pattern, reason, start, hours, crops[], filled, missing, estimated[], nightHeatSet, nightHeatSetHours, inside: { temp[], humidity[], co2[] }, outside: { temp[], solar[] } }` — `start` 00시부터 1시간 간격. 일사는 원본 W/㎡ × 0.0036 = MJ/㎡(기상청 날씨 JSON과 같은 단위)
  - 빈 칸 처리(실측이 아닌 구간은 모두 `estimated[]` `{ field, from, to, hours, method, why }`에 남김): ① `borrow` 계산에 꼭 필요한 값만 이웃 농가 같은 시각 기록으로 — 철원 습도 2023-03-27~05-03(901시간, 습도 센서 설치 전으로 보임) ← 평창 2023 12번 농가 / ② 센서가 통째로 꺼진 주 — 김제 2024-04-09~15(168시간): 바깥은 `asos`(기상청 전주 관측 + 농장과의 시각별 평균 차이, 일사는 비율), 온실 안은 `weekFill`(앞 7일·뒤 7일 같은 시각 평균 + 바깥 변화 × β, β는 앞뒤 3주 기록으로 구함) / ②' 정식 뒤 기록 시작 전 — 김제 2023-08-04~21(432시간, `recordFrom`): 바깥 `asos`, 안 온도 `outsideModel`(바깥 + 기록 첫 14일 시각별 안팎 차이), 습도·CO2 `hourMean` / ③ `interpolate` 24시간 이하 빈 칸은 앞뒤 직선 + 이웃 날 같은 시각 모양(파주 정제와 같은 방식, 광주·철원 몇 곳). 작기 사이 휴작(광주 2023-12-06~2024-01-15)은 `null`. CO2는 화면 표시에만 쓰여 빌리지 않음 → 철원은 전부 `null`. 철원 기록 끝은 작기가 끝난 2023-12-05 15시로 자름
  - `crops[]`: `{ label, plant(정식일), from, to, house, areaPyeong(평), density(주/평), shipKg?(실제 출하 kg, 검증용), record("2023년 데이터 사천 31번 농가 1작기"), hourFrom, hourTo }`. 농가 번호는 해마다 새로 매겨져 항상 연도와 함께 부름
  - 고른 농가(모두 비닐 연동, 같은 여름 2023·같은 겨울 23~24를 겪게 맞춤): 광주 = 2023 데이터 2번 농가 하반기(2023-07-15~12-05) + 2024 데이터 2번 농가 상반기(2024-01-16~07-03, 1년 두 작기) / 사천 = 2023 데이터 31번(2023-07-31~2024-06-25, 평당 출하 66.5kg로 사천 중간값에 가장 가까움) / 김제 = 2023 데이터 18번(정식 2023-08-04, 기록 08-22~2024-07-15, 김제에서 기록이 온전한 유일한 작기) / 철원 = 2023 데이터 9번(2023-03-27~12-05, 겨울 휴작. 평창은 바깥 센서가 없어 뺌). 품질 기준: 60일↑, 안 온도 90%↑·바깥 80%↑ 채움(완숙토마토 113작기 중 81작기 통과)
  - 기상청 비교·보정 `weather` `{ station, stationId, source, solar, before, after, corrections[], solarFrom? }`: 기상청 ASOS 시간자료(가까운 관측소 광주 ← 이천 203(일사 관측 없음, 일사는 수원 119), 사천 ← 진주 192, 김제 ← 전주 146, 철원 95, 원본 `data/농촌진흥청_스마트팜 현장 농가_기상청 정보/`)와 농장 바깥 센서를 비교(`before`·`after`: 기온 평균 차이(농장 − 기상청)·평균 절대 오차·상관, 일사 하루 합 비율). 결과: 철원(차이 0.05℃, 오차 0.7℃, 일사 상관 0.98)·김제(−0.9℃, 1.1℃, 일사 상관 0.99)는 잘 맞음 / 광주 일사(12-15)는 농장 센서가 기상청과 맞지 않아(2024-01 하루 평균 24.5MJ, 수원 대비 달마다 1.1~2.5배, 하루 상관 0.77) 작기 기간 전체를 수원(119) 일사로 바꿈(`replace`, `estimated[]`에 `asos`, 바꾸기 전 비교는 `weather.solarFrom.check`). 약 25km 떨어졌지만 같은 거리의 김제–전주가 상관 0.99라 거리 영향은 작다고 봄 / 광주 기온은 낮에만 최대 +3.9℃ → 햇빛에 데워진 센서로 보고 농장 기온 − 1.52 × 수원 일사(`radiation`, 오차 2.2 → 1.6℃) / 사천은 농장 일사가 진주의 0.67배로 매달 비슷 → 센서 그늘·오염으로 보고 ÷ 0.67(`scale`). 사천 밤 +1~3℃·김제 −0.9℃는 해안·도심 차이로 볼 수 있어 고치지 않음
  - `nightHeatSet`: 그 농가 밤 난방 온도 추정(바깥 0℃ 이하 새벽 0~4시 온실 안 중간값) — 광주 12.2·사천 15.1·김제 14.8·철원 10.6℃. 농가 기록은 이미 난방한 온도라 "난방 안 함"은 따로 계산해야 함(아래 `house.ts`)
  - 겨울 23~24는 세 해 중 가장 따뜻했던 겨울(김제 바깥 3.0℃ vs 22~23 −0.3℃) → 난방비가 평년보다 적게 나올 수 있음
- 온실 구조 값 `src/engine/house.ts` (담당 박서우, 12-14, 아직 화면에 연결 안 됨): 난방부하계수 `HEAT_LOSS_KCAL`(비닐 5.7·유리 5.3 kcal/㎡·h·℃, 커튼 PE 1층·알루미늄 1층·PE+알루미늄 2층 — 농사로 표), 피복 면적 비율 `coverRatio(structure, areaM2)`(내재해형 규격 설계도 치수로 계산: 단동 약 1.65, 연동 1,000㎡ 1.62·3,300㎡ 1.42), `heatLossKcalPerHour`, 난방 안 할 때 밤 온도 = 바깥 + `UNHEATED_NIGHT_OFFSET`(1℃), 단동 보정 `SINGLE_SPAN`(낮 +0.75·밤 −0.75℃, 습도 −4%p — 농진청 비닐온실 단동·연동 비교로 방향 확인, 크기는 게임 설정값)
- 설계 `FarmPlan` (`src/sim/farm-plan.ts`): `{ region, crop, season, mode('build'|'rent'), area(1000|3300), structure('multi'|'single'), cover('vinyl'|'glass'), method('soil'|'hydro'), level(0|1|2) }`. `investmentOf(plan)`이 온실 시공·장비·지원·융자·내 돈·1년 소득(2024 농산물소득조사)·회수 기간(내 돈 ÷ 1년 소득)을 돌려줌. 금액 단위는 만 원
- 교육·체험 연결 `src/data/education.json` (결과 화면 "진짜로 배워보기"): `npm run data:education`(`data/fetch-education.mjs`)이 만듦
  - `{ eventsUpdatedAt, events[], villages[], sources[] }`
  - `events[]`: 농촌진흥청 지방농촌진흥기관 행사일정 API(15160057), 전국 농업기술원·시군 농업기술센터 행사 중 아직 끝나지 않은 것. 파주 → 경기도 → 그 밖 순서 `{ id, center, region('paju'|'gyeonggi'|'other'), title, start, end, applyStart, applyEnd, place, capacity }` (날짜는 `YYYY-MM-DD`, 모르는 값은 `null`)
  - `villages[]`: 한국농어촌공사 농촌체험휴양마을 체험프로그램(15148474 CSV), 경기도 마을. 파주시 마을을 맨 앞에 둠 `{ village, program, detail, sido, sigungu }`. 가격·운영 여부는 없으니 웰촌포털(welchon.com) 링크로 안내
  - 화면에서도 오늘 이후 행사만 보이고, 남은 행사가 없으면 전국 안내 링크를 보여 줌

## 화면 흐름

창업 시뮬레이터(기본 화면, 12-11, 12-14 화면 시안 "팜로그 화면 구성안 (창업 전 판단)" 그대로 맞춤): `/` 시작(스마트팜이 없으면 빈 땅, 있으면 온실이 솟아오르는 장면 · "내 첫 스마트팜" 카드 · 지난 리포트·최저 처음 돈·농사 도감) → `/farm-design` 1 새 스마트팜 설계(지역·방식·작물·면적·온실·피복·재배·장비·작형을 한 줄씩 고르면 온실 그림이 다시 서고 장비가 내려앉음, 장비 칩, 아래 패널에 처음 투자·지원 받으면 내 돈) → `/setup` 2 이번 주 설정값(밤 난방 목표 끔/10/13/15℃ · 천창 여는 온도 22/25/28℃ · 관수량 적게/보통/많이 · 보온커튼 밤 자동(바깥 10℃ 아래면 닫힘), 하루가 흐르는 온실·센서 4칸·이번 주 전기 난방비, 웹에서는 온실 그림 위 "내 온실 들어가 보기" → `/inside`) → `/replay` 3 1주 실측 재생(1시간씩, 요일 칸·내 온실/실제 농부 기록/바깥 그래프·온실 기록, 이슈가 생기면 멈추고 대응 선택, 주 끝에 이번 주 정리와 방제 선택) → 다음 주 `/setup` … → `/report` 4 창업 판단 리포트(판단 카드, 돈 구성·운영 결과·다른 선택 탭) → `/next` 5 다음 단계(결과에 맞춘 순서의 펼침 카드 4개, 공고 보기, 결과 저장). 시작 화면 오른쪽 위 "시안 전환" 버튼(`__DEV__`에서만 보임)은 처음(빈 땅) ↔ 진행 중(저장된 판이 없으면 기본 설계를 1주 실제로 돌린 예시) 모습을 바꿔 봄(저장 데이터는 안 바뀜). 이번 주 설정 화면의 "개발용: 결과 바로 보기"(`__DEV__`에서만)는 남은 주를 지금 설정값 그대로(이슈 대응·방제 없이) 한 번에 돌리고 리포트로 감(`skipToEnd`). 시작 화면과 리포트 오른쪽 위 해·달 버튼은 밝은 모드(12-14 시안 A "밝은 온실") ↔ 어두운 모드를 바꾸고 모든 화면에 바로 적용됨(색 값은 `src/screens/farm/ui.tsx`의 `DARK`·`LIGHT`, 고른 모드는 AsyncStorage `farmlog.theme`에 저장, 기본은 어두운 모드. 색 `P`가 바뀌어도 다시 그려지도록 이 화면 부품들은 React Compiler 자동 캐시를 함수마다 `'use no memo'`로 끔). 진행은 AsyncStorage `farmlog.farm`에 저장(작기를 끝내거나 "결과 저장"을 누른 설계는 `reports`에 쌓여 시작 화면 "지난 리포트"·"최저 처음 돈"에 씀, 주마다 끝 온도·습도 `endTemp`·`endHumidity`).
`/inside` 내 온실 들어가 보기(12-21, 웹 전용, 시안 H "미니어처 온실"): 1인칭 3D 온실. 바닥을 눌러 이동, 끌어서 고개 돌리기, 장갑·가위·바구니·호스, 기둥의 환경제어기 화면을 눌러 천창·커튼·관수·낮밤. 장면은 `src/screens/farm/inside/scene.js`(three.js 0.158.0, 이 화면에 들어올 때만 받음). 온실 모습(키·화방·익은 정도·병든 잎·곁순)과 온습도(그 주 첫날 낮 1시·밤 3시)는 지금 판의 값(`src/sim/hand-work.ts`). 제어기는 이번 주 설정값을 바로 바꾸고, 직접 한 일은 `farmlog.farm`의 `work`에 모았다가 1주 재생이 끝날 때 `runWeek`가 엔진에 넣음 — 물 주기는 `water`, 병든 잎·곁순 자르기는 `prune`(한 주에 한 번으로 침, 자동 관리가 이미 하는 주에는 차이 없음), 열매 따기는 기록만. 재생 화면 정리의 "직접 한 일"은 그 일을 뺀 같은 주와 견준 차이. `npm run check:hand`로 확인. 휴대폰 앱에서는 안내 문구만 나옴.

생육·병해충은 엔진(`growWeek`·`applyWeek`)을 그대로 부르고, 토마토만 운영할 수 있음(다른 작물은 비용만 계산).

이전 게임 화면(12-14 시작 경로를 뺌, 코드는 남아 있음):
시작(작물·온실·연도·작형) → `/play` 플레이 → (위기 주) `/event`에서 대응 선택 → `/play`에서 남은 노동력으로 할 일 카드 → … → `/result` 수확 결과
`/play` 플레이(12-07 B안): "온실 안 지금" = 센서 4칸(실측 + 고른 게 바뀌면 "내 온실 N" — `adjustEnvironment` 값, 광량은 하루 빛 양 DLI로 약함 1.5 미만·보통·강함 3.5 이상) + 탭 셋(온실 장면 `src/screens/parts/greenhouse-scene.tsx` — 고른 카드·위기 선택의 설비가 그림에 나타남 / 온도 그래프 / 습도 그래프, 점선 = 내 온실). 그 아래 내 토마토(활력·수분·병해 위험 가로 막대, 생육 단계 이름 `growthStageOfWeek`) → 박 농부 → 할 일 카드
`/result` 결과: 맨 위 등급·상품 수확률·수확률·상품 비율·순이익, "이번 농사 수입"(매출·비용·순이익·소득률, `src/engine/budget.ts`), 원인 분석(위기 피해 포함)·농사 장부·얻은 지식 탭, "진짜로 배워보기"(education.json 행사 3개·체험마을 3개 `src/screens/parts/edu-section.tsx` + 전국 교육 안내 링크)

개발용: 플레이 화면의 "⏩ 개발용: 바로 결과" 버튼은 남은 주를 한 번에 넘김(`__DEV__`에서만 보임, 배포 전에 지움)

`/dex` 농사 도감(카드 37장 `src/data/dex-cards.ts`, 얻는 길: 위기 대응·할 일 카드 첫 사용·생육 단계·병해충 첫 발생(`WeekLog.pest.outbreaks`) `src/screens/dex-unlocks.ts`, 목록 정리 `docs/코드설명/04_도감카드_목록.txt`), `/records` 내 기록(조합별 최고 기록, 칸을 누르면 그 조합으로 새 판)

기기 저장(AsyncStorage, 서버 없음): `farmlog.dex` 모은 도감 카드, `farmlog.records` 연도 × 작형 × 온실 조합별 최고 기록(등급 먼저, 같으면 상품 수확률 — 12/9 전 기록은 수확률), `farmlog.save` 하던 판(주가 끝날 때마다 저장해 앱을 껐다 켜도 이어 하기, 판이 끝나면 지움. `version`이 `SAVE_VERSION`(지금 4, 12/12 생육 상태 + 예산(설비·장부)을 합침)과 다르면 버리고 새 판 — 게임 상태 모양이 바뀌면 올림). 시작 화면·내 기록이 같이 쓰는 선택지는 `src/screens/game-options.ts`.

디자인 부품 미리보기는 `/design` 화면에 있습니다.
