# 시나리오 포맷 (`lifegame-scenario/1`)

> Limbus Company 비공식 팬게임 · 인생 게임 워크샵

시나리오는 JSON 파일 하나입니다. 게임 안의 **시나리오 만들기**에서 작성하면 실시간으로 검사하고 보드를 미리 보여줍니다.
`workshop/scenarios/gray-city-life.json` 이 완성된 예제입니다.

## 전체 구조

```json
{
  "format": "lifegame-scenario/1",
  "id": "my-scenario",          // 영어 소문자·숫자·-·_ (파일 이름 = id.json)
  "title": "제목",
  "author": "작성자",
  "version": "1.0.0",
  "description": "워크샵에 보일 설명",
  "tags": ["태그"],
  "settings": { ... },
  "skills":   [ ... ],
  "careers":  [ ... ],
  "enemies":  [ ... ],
  "events":   [ ... ],
  "board":    [ ... ],
  "endings":  [ ... ],
  "titles":   [ ... ]
}
```

## settings

| 키 | 기본값 | 설명 |
|---|---|---|
| `currency` | `"원"` | 화폐 단위 |
| `startMoney` | 1000 | 시작 돈 |
| `startHp` | 60 | 시작 HP |
| `startSanity` | 0 | 시작 정신력(SP) |
| `spinner` | `[1, 6]` | 룰렛 범위 |
| `startSkills` | `[]` | 직업 없이도 가진 스킬 |
| `combat.sanityMin/Max` | -45 / 45 | SP 범위 (최저치 = 패닉) |
| `combat.clashWinSanity` | 10 | 합 승리 시 SP |
| `combat.clashLoseSanity` | -5 | 합 패배 시 SP |
| `combat.killSanity` | 10 | 처치 시 SP |
| `combat.choicesPerDie` | 2 | 매 턴 주사위마다 제시되는 스킬 수 |
| `combat.defeatMoneyLossPercent` | 30 | 전투 패배 시 잃는 돈 % |
| `combat.defeatHpRestorePercent` | 50 | 패배 후 회복되는 HP % |

## skills — 코인 합 전투

```json
{ "id": "slash", "name": "베기", "kind": "attack", "type": "slash", "base": 4, "coins": 2, "coinPower": 3, "desc": "" }
```

- `kind`: `attack`(공격) · `guard`(수비: 위력만큼 피해 흡수) · `evade`(회피: 들어오는 코인보다 위력이 높으면 무효)
- `type`: `slash`(참격) · `pierce`(관통) · `blunt`(타격) — 적의 `resist` 배율에 쓰임
- 위력 = `base` + 앞면 수 × `coinPower` (`coinPower` 가 음수면 앞면이 나올수록 약해지는 스킬)
- 코인 앞면 확률 = 50% + SP%

**전투 규칙 요약**
1. 매 턴 속도 주사위를 굴리고, 주사위마다 스킬 선택지 2개가 제시됩니다.
2. 서로를 노린 공격끼리, 또는 내 주사위가 더 빠르면 적 주사위를 끌어와 **합**을 합니다.
3. 합: 양쪽이 남은 코인을 던져 위력이 낮은 쪽이 코인 1개를 잃음 → 한쪽 코인이 0이 될 때까지.
4. 이긴 쪽이 남은 코인으로 공격. 코인마다 위력이 누적되며 매 코인 피해.
5. SP 가 최저치면 그 턴 패닉(행동 불가), 이후 SP 0 으로 회복.

## careers

```json
{ "id": "fixer7", "name": "7급 해결사", "salary": 650, "skills": ["slash", "dodge"],
  "speed": [3, 7], "dice": 2, "hp": 75, "requires": [{ "flag": "academy" }], "desc": "" }
```
`dice` = 속도 주사위 수(턴당 행동 수), `hp` = 최대 HP 변경(선택), `requires` = 선택 조건.

## enemies

```json
{ "id": "boss", "name": "두목", "hp": 90, "speed": [3, 7], "dice": 2, "sanity": 10,
  "skills": ["combo", "guard"], "resist": { "slash": 0.5, "pierce": 1, "blunt": 1.5 },
  "reward": { "money": 5000, "effects": [{ "type": "flag", "value": "boss-slain" }] } }
```

## events

```json
{ "id": "ev-wallet", "title": "떨어진 지갑", "text": "본문", "minor": false,
  "effects": [],                                   // 이벤트가 열릴 때 바로 적용 (선택)
  "choices": [
    { "label": "돌려준다", "effects": [{ "type": "sanity", "value": 10 }], "text": "선택 후 나오는 글(선택)" },
    { "label": "뇌물 (500)", "requires": [{ "stat": "money", "op": ">=", "value": 500 }], "effects": [...] }
  ] }
```
`minor: true` 인 이벤트는 인생 타임라인(인생 카드)에 기록되지 않습니다. `choices` 가 없으면 "확인" 버튼만 나옵니다.

### 효과(effects)

| type | 값 | 설명 |
|---|---|---|
| `money` / `hp` / `maxHp` / `sanity` | 숫자 | 증감 |
| `skill_add` / `skill_remove` | 스킬 id | 스킬 얻기/잃기 |
| `career` | 직업 id | 직업 변경 |
| `flag` / `unflag` | 문자열 | 플래그 켜기/끄기 (조건·엔딩·칭호에 사용) |
| `combat` | `"enemies": [id...]` | 전투 |
| `move` | 숫자 | n칸 이동 |
| `goto` | 칸 id | 순간이동 |
| `event` | 이벤트 id | 다른 이벤트 이어서 실행 |
| `salary` | 숫자 | 월급 n번 |
| `log` | 문자열 | 기록 출력 (`"remember": true` 면 타임라인에도) |
| `random` | `"options": [{ "weight", "text", "effects" }]` | 가중치 무작위 |

### 조건(requires / conditions)

```json
{ "stat": "money", "op": ">=", "value": 5000 }
{ "flag": "academy" }        { "notFlag": "academy" }
{ "career": "fixer7" }       { "hasSkill": "slash" }
{ "ending": "legend" }       { "grade": "S" }           // 칭호에서만 의미 있음
```
`stat`: `money hp maxHp sanity turn clashWins kills combatsWon combatsLost panics eventsSeen score`
`op`: `> >= < <= == !=`

## board

```json
{ "id": "t1", "type": "event", "label": "칸 이름", "event": "ev-wallet", "next": ["t2"], "x": 1, "y": 0 }
```

| type | 추가 키 | 설명 |
|---|---|---|
| `start` | | 출발 (정확히 1개) |
| `blank` | | 아무 일 없음 |
| `event` | `event` | 이벤트 |
| `random` | `pool: [이벤트 id]` | 무작위 이벤트 (없으면 전체) |
| `combat` | `enemies: [id]` | 전투 |
| `payday` | `bonus` | 월급 (지나가기만 해도 받음) |
| `career` | `careers: [id]` | 직업 선택 (반드시 멈춤, 생략 시 전체) |
| `money` | `value` | 돈 증감 |
| `branch` | `text` | 갈림길 — `next` 가 2개 이상이면 플레이어가 고름 |
| `end` | `bonus` | 은퇴 (게임 종료) |

공통: `next`(다음 칸들), `stop: true`(지나가지 못하고 멈춤), `effects`(도착 시 효과), `text`, `hint`(갈림길 선택지 설명), `x`/`y`(보드 좌표, 모든 칸에 넣으면 그대로 배치 · 없으면 자동 배치).

## endings

위에서부터 처음으로 조건을 모두 만족하는 엔딩이 선택됩니다. 마지막에는 조건 없는 기본 엔딩을 두세요.
```json
{ "id": "legend", "title": "전설의 해결사", "text": "...", "score": 3000, "conditions": [{ "flag": "boss-slain" }] }
```
최종 점수 = 돈 + 엔딩 `score` → 등급 S(15000+) · A(10000+) · B(6000+) · C(3000+) · D

## titles (시나리오 전용 칭호)

```json
{ "id": "boss-slayer", "name": "두목 사냥꾼", "desc": "두목을 쓰러뜨렸다.", "rarity": "epic", "conditions": [{ "flag": "boss-slain" }] }
```
`rarity`: `common` · `rare` · `epic` · `legend`. 은퇴 시점에 조건을 만족하면 획득하고 프로필에 영구 저장됩니다.

## 원작 요소 사용 안내

이 게임은 **Limbus Company 의 비공식 팬게임**입니다. 원작 캐릭터·설정을 쓴 시나리오는 Project Moon 의 2차 창작 가이드라인을 지켜 주세요. 원작 일러스트·음악 등 에셋 파일을 직접 넣지 말고, 판매·유료화는 금지입니다.
