# 인생 게임 워크샵

> ⚠ **Limbus Company(림버스 컴퍼니)의 비공식 팬게임입니다.**
> Project Moon 과 제휴·승인 관계가 없으며, 원작 관련 모든 권리는 Project Moon 에 있습니다.
> 모든 기능은 **무료·비영리**입니다.

혼자서 한 사람의 인생을 살아보는 **1인용 인생 게임 틀**입니다.
누구나 프로젝트 문 세계관(또는 자신만의 세계관)으로 인생 시나리오를 만들고 **워크샵**에 무료로 올릴 수 있습니다.
전투는 림버스 컴퍼니식 **코인 합 전투**로 진행됩니다.

## 기능

- 🎲 **인생 게임** — 룰렛 이동, 직업·월급날·갈림길·이벤트·은퇴, 점수와 S~D 등급
- ⚔ **코인 합 전투** — 기본 위력 + 코인, 정신력(SP)에 따른 앞면 확률, 합·속도 주사위·끌어오기, 수비/회피, 패닉
- 🎖 **칭호** — 공통 칭호 + 시나리오 전용 칭호, 프로필에 영구 저장, 장착하면 이름 앞에 표시
- 🖼 **인생 카드** — 산 인생(엔딩·스탯·재산 그래프·타임라인·칭호)을 PNG 이미지로 저장
- ✏ **시나리오 에디터** — JSON 몰라도 OK: 탭·폼 방식, 보드를 눌러 칸 추가/갈림길, 이름으로 고르는 드롭다운, 되돌리기, 예제 복사해서 시작, 실시간 검사, 테스트 플레이
- 🛠 **워크샵** — 커뮤니티 시나리오 구독, 파일/URL 가져오기, 업로드(GitHub PR, 자동 검사)
- 📱 **모바일 최적화** — 휴대폰에서 하단 고정 버튼, 아래에서 올라오는 선택 창, 전체 화면 전투
- 🕹 **쉬운 조작** — 스페이스 하나로 진행, 숫자 키 선택, 전투 자동 선택(A), 합 승률 미리보기, 빠르게 모드

## 실행

빌드가 필요 없습니다. 아무 정적 서버로 열면 됩니다.

```bash
python3 -m http.server 8000
# http://localhost:8000
```

`index.html` 을 그냥 더블클릭해도 플레이·에디터는 동작하지만, 커뮤니티 목록은 서버(또는 GitHub Pages)에서만 불러옵니다.

### 무료 배포 (GitHub Pages)

1. 저장소 Settings → Pages → Source: **GitHub Actions**
2. `main` 에 반영되면 `.github/workflows/workshop.yml` 이 목록을 갱신하고 배포합니다.
3. 포크했다면 `js/config.js` 의 `repo` 를 자기 저장소로 바꾸세요.

## 시나리오 만들기 → 워크샵 업로드

1. 게임에서 **시나리오 만들기** → 작성 → **테스트 플레이**
2. **워크샵에 업로드** → GitHub 에서 `Propose new file` → `Create pull request`
3. 자동 검사(검증 + 시뮬레이션)를 통과하고 병합되면 모두의 커뮤니티 목록에 나타납니다.

작성법: [docs/SCENARIO_FORMAT.md](docs/SCENARIO_FORMAT.md) · 예제: [workshop/scenarios/gray-city-life.json](workshop/scenarios/gray-city-life.json)

```bash
node tools/build.mjs                          # 모든 시나리오 검증 + 목록/내장 파일 생성
node tools/simulate.mjs <시나리오.json> 200    # 200판 자동 플레이로 밸런스 확인
```

## 구조

```
index.html            화면
css/style.css
js/scenario.js        시나리오 포맷 · 검증 (Node 겸용)
js/combat.js          코인 합 전투 엔진 (UI 없음, Node 겸용)
js/engine.js          인생 게임 보드 엔진
js/titles.js          칭호 · 프로필
js/lifecard.js        인생 카드 이미지
js/workshop.js        라이브러리 · 워크샵
js/ui.js, js/app.js   화면 · 조작
js/builtin.js         (자동 생성) 기본 내장 시나리오
workshop/             커뮤니티 시나리오 + index.json
tools/                검증 · 목록 생성 · 시뮬레이터
```

## 2차 창작 안내

원작 캐릭터·설정을 쓰는 시나리오는 Project Moon 의 2차 창작 가이드라인을 지켜 주세요.
원작 이미지·음악 파일을 직접 넣지 말고, 판매·유료화는 하지 않습니다.
