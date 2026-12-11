/*
 * 시나리오 포맷 정의 · 검증 · 기본값 채우기
 * 브라우저(window.LG)와 Node(module.exports) 양쪽에서 동작합니다.
 */
(function (root) {
  const LG = (root.LG = root.LG || {});

  const FORMAT = "lifegame-scenario/1";

  const TILE_TYPES = {
    start: "출발",
    blank: "빈 칸",
    event: "이벤트",
    random: "무작위 이벤트",
    combat: "전투",
    payday: "월급날",
    career: "직업 선택",
    money: "돈",
    branch: "갈림길",
    end: "은퇴(도착)",
  };

  const SKILL_KINDS = { attack: "공격", guard: "수비", evade: "회피" };
  const DAMAGE_TYPES = { slash: "참격", pierce: "관통", blunt: "타격" };
  const EFFECT_TYPES = [
    "money", "hp", "maxHp", "sanity", "skill_add", "skill_remove", "career",
    "flag", "unflag", "combat", "move", "goto", "event", "salary", "log", "random",
  ];
  const STATS = ["money", "hp", "maxHp", "sanity", "turn", "clashWins", "kills", "combatsWon", "combatsLost", "panics", "eventsSeen", "score"];
  const GRADES = [["S", 15000], ["A", 10000], ["B", 6000], ["C", 3000], ["D", -Infinity]];
  const RARITIES = { common: "일반", rare: "희귀", epic: "영웅", legend: "전설" };
  const OPS = [">", ">=", "<", "<=", "==", "!="];

  const DEFAULT_SETTINGS = {
    currency: "원",
    startMoney: 1000,
    startHp: 60,
    startSanity: 0,
    spinner: [1, 6],
    startSkills: [],
    combat: {
      sanityMin: -45,
      sanityMax: 45,
      clashWinSanity: 10,
      clashLoseSanity: -5,
      killSanity: 10,
      choicesPerDie: 2,
      defeatMoneyLossPercent: 30,
      defeatHpRestorePercent: 50,
    },
  };

  function clone(o) {
    return JSON.parse(JSON.stringify(o));
  }

  function deepDefaults(target, defaults) {
    for (const k of Object.keys(defaults)) {
      if (target[k] === undefined) target[k] = clone(defaults[k]);
      else if (
        defaults[k] && typeof defaults[k] === "object" && !Array.isArray(defaults[k]) &&
        target[k] && typeof target[k] === "object"
      ) deepDefaults(target[k], defaults[k]);
    }
    return target;
  }

  /** 누락된 값을 기본값으로 채운 사본을 돌려줍니다. */
  function normalize(input) {
    const s = clone(input);
    s.format = s.format || FORMAT;
    s.version = s.version || "1.0.0";
    s.tags = s.tags || [];
    s.settings = deepDefaults(s.settings || {}, DEFAULT_SETTINGS);
    for (const key of ["careers", "skills", "enemies", "events", "board", "endings", "titles"]) s[key] = s[key] || [];
    for (const sk of s.skills) {
      sk.kind = sk.kind || "attack";
      sk.type = sk.type || "slash";
      sk.base = sk.base ?? 3;
      sk.coins = sk.coins ?? 1;
      sk.coinPower = sk.coinPower ?? 2;
    }
    for (const en of s.enemies) {
      en.hp = en.hp ?? 30;
      en.speed = en.speed || [2, 5];
      en.dice = en.dice ?? 1;
      en.sanity = en.sanity ?? 0;
      en.resist = en.resist || {};
      en.reward = en.reward || {};
    }
    for (const c of s.careers) {
      c.salary = c.salary ?? 0;
      c.skills = c.skills || [];
      c.speed = c.speed || [2, 6];
      c.dice = c.dice ?? 1;
    }
    for (const t of s.board) t.next = t.next || [];
    return s;
  }

  /** 시나리오를 검사해 { errors, warnings } 를 돌려줍니다. */
  function validate(input) {
    const errors = [];
    const warnings = [];
    if (!input || typeof input !== "object") return { errors: ["시나리오가 객체가 아닙니다."], warnings };
    const s = normalize(input);

    if (!s.id || !/^[a-z0-9][a-z0-9-_]{1,63}$/.test(s.id))
      errors.push("id 는 영어 소문자/숫자/-/_ 로 2~64자여야 합니다.");
    if (!s.title) errors.push("title(제목)이 필요합니다.");
    if (!s.author) warnings.push("author(작성자)가 비어 있습니다.");
    if (s.format !== FORMAT) warnings.push(`format 이 "${FORMAT}" 이 아닙니다.`);

    const idSet = (list, label) => {
      const set = new Set();
      list.forEach((x, i) => {
        if (!x.id) errors.push(`${label}[${i}] 에 id 가 없습니다.`);
        else if (set.has(x.id)) errors.push(`${label} id "${x.id}" 가 중복됩니다.`);
        set.add(x.id);
      });
      return set;
    };
    const skills = idSet(s.skills, "skills");
    const careers = idSet(s.careers, "careers");
    const enemies = idSet(s.enemies, "enemies");
    const events = idSet(s.events, "events");
    const tiles = idSet(s.board, "board");
    const endingIds = idSet(s.endings, "endings");
    idSet(s.titles, "titles");

    const needSkill = (id, where) => { if (!skills.has(id)) errors.push(`${where}: 없는 스킬 "${id}"`); };

    s.skills.forEach((sk) => {
      if (!SKILL_KINDS[sk.kind]) errors.push(`스킬 ${sk.id}: kind 는 ${Object.keys(SKILL_KINDS).join("/")} 중 하나`);
      if (!DAMAGE_TYPES[sk.type]) errors.push(`스킬 ${sk.id}: type 은 ${Object.keys(DAMAGE_TYPES).join("/")} 중 하나`);
      if (!(sk.coins >= 1 && sk.coins <= 10)) errors.push(`스킬 ${sk.id}: coins 는 1~10`);
    });
    s.settings.startSkills.forEach((id) => needSkill(id, "settings.startSkills"));
    s.careers.forEach((c) => {
      c.skills.forEach((id) => needSkill(id, `직업 ${c.id}`));
      if (c.skills.length === 0) warnings.push(`직업 ${c.id}: 스킬이 없습니다.`);
    });
    s.enemies.forEach((e) => {
      (e.skills || []).forEach((id) => needSkill(id, `적 ${e.id}`));
      if (!e.skills || e.skills.length === 0) errors.push(`적 ${e.id}: 스킬이 최소 1개 필요합니다.`);
      if (e.reward.effects) checkEffects(e.reward.effects, `적 ${e.id} 보상`);
    });

    function checkCondition(c, where) {
      if (!c) return;
      if (c.flag !== undefined || c.notFlag !== undefined) return;
      if (c.grade !== undefined) { if (!GRADES.some(([g]) => g === c.grade)) errors.push(`${where}: grade 는 S/A/B/C/D 중 하나`); return; }
      if (c.ending !== undefined) { if (!endingIds.has(c.ending)) errors.push(`${where}: 없는 엔딩 "${c.ending}"`); return; }
      if (c.career !== undefined) { if (!careers.has(c.career)) errors.push(`${where}: 없는 직업 "${c.career}"`); return; }
      if (c.hasSkill !== undefined) { needSkill(c.hasSkill, where); return; }
      if (!STATS.includes(c.stat)) errors.push(`${where}: 조건 stat 은 ${STATS.join("/")} 중 하나`);
      if (!OPS.includes(c.op)) errors.push(`${where}: 조건 op 는 ${OPS.join(" ")} 중 하나`);
    }
    function checkEffects(list, where) {
      if (!Array.isArray(list)) { errors.push(`${where}: effects 는 배열이어야 합니다.`); return; }
      list.forEach((ef) => {
        if (!EFFECT_TYPES.includes(ef.type)) { errors.push(`${where}: 알 수 없는 효과 "${ef.type}"`); return; }
        if (ef.type === "skill_add" || ef.type === "skill_remove") needSkill(ef.value, where);
        if (ef.type === "career" && !careers.has(ef.value)) errors.push(`${where}: 없는 직업 "${ef.value}"`);
        if (ef.type === "combat") (ef.enemies || []).forEach((id) => { if (!enemies.has(id)) errors.push(`${where}: 없는 적 "${id}"`); });
        if (ef.type === "goto" && !tiles.has(ef.value)) errors.push(`${where}: 없는 칸 "${ef.value}"`);
        if (ef.type === "event" && !events.has(ef.value)) errors.push(`${where}: 없는 이벤트 "${ef.value}"`);
        if (ef.type === "random") (ef.options || []).forEach((o, i) => checkEffects(o.effects || [], `${where} random[${i}]`));
      });
    }

    s.events.forEach((ev) => {
      if (ev.effects) checkEffects(ev.effects, `이벤트 ${ev.id}`);
      (ev.choices || []).forEach((ch, i) => {
        const w = `이벤트 ${ev.id} 선택지 ${i + 1}`;
        if (!ch.label) errors.push(`${w}: label 이 없습니다.`);
        (ch.requires || []).forEach((c) => checkCondition(c, w));
        checkEffects(ch.effects || [], w);
      });
    });

    if (s.board.length === 0) errors.push("board 에 칸이 하나도 없습니다.");
    const starts = s.board.filter((t) => t.type === "start");
    if (starts.length !== 1) errors.push("start 칸은 정확히 1개여야 합니다.");
    if (!s.board.some((t) => t.type === "end")) errors.push("end 칸이 최소 1개 필요합니다.");
    s.board.forEach((t) => {
      const w = `칸 ${t.id}`;
      if (!TILE_TYPES[t.type]) errors.push(`${w}: 알 수 없는 type "${t.type}"`);
      t.next.forEach((n) => { if (!tiles.has(n)) errors.push(`${w}: next 의 "${n}" 칸이 없습니다.`); });
      if (t.type !== "end" && t.next.length === 0) errors.push(`${w}: end 가 아닌데 next 가 없습니다.`);
      if (t.type === "event" && !events.has(t.event)) errors.push(`${w}: 없는 이벤트 "${t.event}"`);
      if (t.type === "random") (t.pool || []).forEach((id) => { if (!events.has(id)) errors.push(`${w}: 없는 이벤트 "${id}"`); });
      if (t.type === "combat") {
        const list = t.enemies || (t.enemy ? [t.enemy] : []);
        if (list.length === 0) errors.push(`${w}: 전투 칸에 enemies 가 없습니다.`);
        list.forEach((id) => { if (!enemies.has(id)) errors.push(`${w}: 없는 적 "${id}"`); });
      }
      if (t.type === "career") (t.careers || []).forEach((id) => { if (!careers.has(id)) errors.push(`${w}: 없는 직업 "${id}"`); });
      if (t.effects) checkEffects(t.effects, w);
    });

    // 도달 가능성 검사
    if (starts.length === 1) {
      const byId = Object.fromEntries(s.board.map((t) => [t.id, t]));
      const seen = new Set([starts[0].id]);
      const queue = [starts[0].id];
      let reachEnd = false;
      while (queue.length) {
        const t = byId[queue.shift()];
        if (!t) continue;
        if (t.type === "end") reachEnd = true;
        for (const n of t.next) if (!seen.has(n)) { seen.add(n); queue.push(n); }
      }
      if (!reachEnd) errors.push("start 에서 end 까지 갈 수 있는 길이 없습니다.");
      s.board.forEach((t) => { if (!seen.has(t.id)) warnings.push(`칸 ${t.id}: start 에서 도달할 수 없습니다.`); });
    }

    s.endings.forEach((en) => (en.conditions || []).forEach((c) => checkCondition(c, `엔딩 ${en.id}`)));
    s.titles.forEach((t) => {
      if (!t.name) errors.push(`칭호 ${t.id}: name 이 없습니다.`);
      if (t.rarity && !RARITIES[t.rarity]) errors.push(`칭호 ${t.id}: rarity 는 ${Object.keys(RARITIES).join("/")} 중 하나`);
      (t.conditions || []).forEach((c) => checkCondition(c, `칭호 ${t.id}`));
    });
    if (!s.endings.some((e) => !e.conditions || e.conditions.length === 0))
      warnings.push("조건 없는 기본 엔딩이 없으면 일부 플레이어가 엔딩을 못 받을 수 있습니다.");

    return { errors, warnings };
  }

  /** 에디터의 "추가" 버튼용 템플릿 */
  const TEMPLATES = {
    skill: { id: "new-skill", name: "새 스킬", kind: "attack", type: "slash", base: 4, coins: 2, coinPower: 3, desc: "" },
    career: { id: "new-career", name: "새 직업", salary: 300, skills: [], speed: [2, 6], dice: 1, desc: "" },
    enemy: { id: "new-enemy", name: "새 적", hp: 40, speed: [2, 5], dice: 1, skills: [], resist: { slash: 1, pierce: 1, blunt: 1 }, reward: { money: 200 } },
    event: {
      id: "new-event", title: "새 이벤트", text: "무슨 일이 일어났다.",
      choices: [
        { label: "선택 1", effects: [{ type: "money", value: 100 }] },
        { label: "선택 2", effects: [{ type: "sanity", value: -5 }] },
      ],
    },
    tile: { id: "t-new", type: "blank", label: "", next: [] },
    title: { id: "new-title", name: "새 칭호", desc: "조건을 달성하면 얻는다.", rarity: "rare", conditions: [{ stat: "kills", op: ">=", value: 3 }] },
    ending: { id: "new-ending", title: "새 엔딩", text: "", conditions: [{ stat: "money", op: ">=", value: 5000 }], score: 0 },
  };

  function emptyScenario() {
    return normalize({
      format: FORMAT,
      id: "my-scenario",
      title: "나의 인생 시나리오",
      author: "",
      version: "1.0.0",
      description: "",
      tags: [],
      settings: clone(DEFAULT_SETTINGS),
      skills: [
        { id: "strike", name: "주먹질", kind: "attack", type: "blunt", base: 3, coins: 2, coinPower: 2 },
        { id: "guard", name: "막기", kind: "guard", type: "blunt", base: 4, coins: 1, coinPower: 3 },
      ],
      careers: [{ id: "citizen", name: "시민", salary: 200, skills: ["strike", "guard"], speed: [2, 6] }],
      enemies: [{ id: "thug", name: "깡패", hp: 30, speed: [2, 5], skills: ["strike"], reward: { money: 200 } }],
      events: [],
      board: [
        { id: "start", type: "start", label: "출발", next: ["t1"] },
        { id: "t1", type: "career", label: "직업", next: ["t2"] },
        { id: "t2", type: "payday", label: "월급", next: ["t3"] },
        { id: "t3", type: "combat", label: "싸움", enemies: ["thug"], next: ["end"] },
        { id: "end", type: "end", label: "은퇴", next: [] },
      ],
      endings: [{ id: "normal", title: "평범한 인생", text: "그럭저럭 살았다." }],
      titles: [],
    });
  }

  const api = { FORMAT, GRADES, RARITIES, TILE_TYPES, SKILL_KINDS, DAMAGE_TYPES, EFFECT_TYPES, STATS, OPS, DEFAULT_SETTINGS, TEMPLATES, normalize, validate, emptyScenario, clone };
  LG.Scenario = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
