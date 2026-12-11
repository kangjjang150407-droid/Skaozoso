/*
 * 칭호 시스템
 *  - 기본 칭호(모든 시나리오 공통) + 시나리오 전용 칭호(scenario.titles)
 *  - 획득한 칭호는 브라우저(localStorage) 프로필에 영구 저장되고, 장착해서 이름 앞에 표시할 수 있음
 */
(function (root) {
  const LG = (root.LG = root.LG || {});

  const BUILTIN = [
    { id: "first-step", name: "첫걸음", desc: "인생 게임을 처음 끝까지 플레이했다.", rarity: "common", conditions: [] },
    { id: "clash-novice", name: "합의 맛", desc: "한 판에서 합을 5번 이겼다.", rarity: "common", conditions: [{ stat: "clashWins", op: ">=", value: 5 }] },
    { id: "clash-master", name: "합의 달인", desc: "한 판에서 합을 20번 이겼다.", rarity: "epic", conditions: [{ stat: "clashWins", op: ">=", value: 20 }] },
    { id: "hunter", name: "뒷골목 사냥꾼", desc: "한 판에서 적을 5명 쓰러뜨렸다.", rarity: "rare", conditions: [{ stat: "kills", op: ">=", value: 5 }] },
    { id: "undefeated", name: "무패", desc: "전투를 3번 이상 하고 한 번도 지지 않았다.", rarity: "epic", conditions: [{ stat: "combatsWon", op: ">=", value: 3 }, { stat: "combatsLost", op: "==", value: 0 }] },
    { id: "rich", name: "벼락부자", desc: "돈 10000 이상으로 은퇴했다.", rarity: "rare", conditions: [{ stat: "money", op: ">=", value: 10000 }] },
    { id: "broke", name: "빈털터리", desc: "돈 0 이하로 은퇴했다.", rarity: "common", conditions: [{ stat: "money", op: "<=", value: 0 }] },
    { id: "panic", name: "정신줄 놓음", desc: "패닉에 3번 빠졌다.", rarity: "rare", conditions: [{ stat: "panics", op: ">=", value: 3 }] },
    { id: "calm", name: "강철 멘탈", desc: "정신력 최대치로 은퇴했다.", rarity: "epic", conditions: [{ stat: "sanity", op: ">=", value: 45 }] },
    { id: "survivor", name: "구사일생", desc: "HP 5 이하로 은퇴했다.", rarity: "rare", conditions: [{ stat: "hp", op: "<=", value: 5 }, { stat: "hp", op: ">", value: 0 }] },
    { id: "grade-s", name: "S급 인생", desc: "최종 등급 S 를 받았다.", rarity: "legend", conditions: [{ grade: "S" }] },
    { id: "grade-a", name: "잘 산 인생", desc: "최종 등급 A 를 받았다.", rarity: "epic", conditions: [{ grade: "A" }] },
    { id: "grade-d", name: "그래도 살았다", desc: "최종 등급 D 를 받았다.", rarity: "common", conditions: [{ grade: "D" }] },
    { id: "speedrun", name: "급행 인생", desc: "10턴 안에 은퇴했다.", rarity: "rare", conditions: [{ stat: "turn", op: "<=", value: 10 }] },
  ];

  const PROFILE_KEY = "lg.profile.v1";

  function loadProfile() {
    try {
      const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "null");
      if (p) return p;
    } catch (e) { /* 무시 */ }
    return { titles: {}, equipped: null, games: 0 };
  }

  function saveProfile(p) {
    try { localStorage.setItem(PROFILE_KEY, JSON.stringify(p)); } catch (e) { /* 저장 불가 환경 */ }
  }

  const Titles = {
    BUILTIN,
    loadProfile,
    saveProfile,

    /** 시나리오에서 쓸 수 있는 전체 칭호 목록 */
    all(scenario) {
      const scn = (scenario && scenario.titles || []).map((t) => Object.assign({ scenario: scenario.id, scenarioTitle: scenario.title }, t));
      return BUILTIN.concat(scn);
    },

    /** 고유 키: 시나리오 칭호는 시나리오 id 로 구분 */
    key(t) {
      return t.scenario ? `${t.scenario}:${t.id}` : `core:${t.id}`;
    },

    /** 게임 종료 시 플레이어가 새로 얻은 칭호 계산 */
    evaluate(game, player) {
      const got = [];
      for (const t of Titles.all(game.scenario)) {
        const ok = (t.conditions || []).every((c) => LG.Rules.check(game, player, c));
        if (ok) got.push(t);
      }
      return got;
    },

    /** 프로필에 저장. 새로 얻은 것만 반환 */
    unlock(list) {
      const p = loadProfile();
      const fresh = [];
      for (const t of list) {
        const k = Titles.key(t);
        if (!p.titles[k]) {
          p.titles[k] = { name: t.name, desc: t.desc, rarity: t.rarity || "common", scenario: t.scenarioTitle || null, at: Date.now() };
          fresh.push(t);
        }
      }
      p.games = (p.games || 0) + 1;
      saveProfile(p);
      return fresh;
    },

    equip(key) {
      const p = loadProfile();
      p.equipped = key && p.titles[key] ? key : null;
      saveProfile(p);
    },

    equippedName() {
      const p = loadProfile();
      return p.equipped && p.titles[p.equipped] ? p.titles[p.equipped].name : "";
    },
  };

  LG.Titles = Titles;
})(typeof window !== "undefined" ? window : globalThis);
