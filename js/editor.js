/*
 * 시나리오 에디터 (폼 방식) — JSON 을 몰라도 만들 수 있게
 *  탭: 기본 정보 · 보드 · 이벤트 · 적 · 스킬 · 직업 · 엔딩 · 칭호 · JSON(고급)
 *  - id 는 자동으로 만들어지고, 다른 곳에서는 이름으로 고름
 *  - 되돌리기(최대 60단계), 초안 자동 저장, 실시간 검사
 */
(function () {
  const LG = window.LG;
  const h = LG.h;
  const S_ = LG.Scenario;
  const DRAFT = "lg.editor.draft";

  const TABS = [
    ["info", "기본 정보"], ["board", "보드"], ["events", "이벤트"], ["enemies", "적"],
    ["skills", "스킬"], ["careers", "직업"], ["endings", "엔딩"], ["titles", "칭호"], ["json", "JSON (고급)"],
  ];
  const EFFECT_LABEL = {
    money: "돈 ±", hp: "HP ±", maxHp: "최대 HP ±", sanity: "정신력 ±", skill_add: "스킬 얻기", skill_remove: "스킬 잃기",
    career: "직업 바꾸기", flag: "플래그 켜기", unflag: "플래그 끄기", combat: "전투", move: "n칸 이동", goto: "칸으로 이동",
    event: "이벤트 이어서", salary: "월급 n번", log: "기록 남기기", random: "무작위 결과",
  };
  const COND_LABEL = { stat: "수치 비교", flag: "플래그 있음", notFlag: "플래그 없음", career: "직업이", hasSkill: "스킬 보유", ending: "엔딩이", grade: "등급이" };
  const STAT_LABEL = { money: "돈", hp: "HP", maxHp: "최대 HP", sanity: "정신력", turn: "턴", clashWins: "합 승리 수", kills: "처치 수", combatsWon: "전투 승리", combatsLost: "전투 패배", panics: "패닉 수", eventsSeen: "본 이벤트 수", score: "점수" };

  const E = {
    s: null, tab: "info", sel: null, history: [], timer: null,

    open(scn) {
      if (scn) E.load(S_.clone(scn));
      else if (!E.s) {
        let d = null;
        try { d = JSON.parse(localStorage.getItem(DRAFT) || "null"); } catch (e) { /* 무시 */ }
        E.load(d || S_.emptyScenario());
      }
      E.render();
    },

    load(scn) {
      E.s = S_.normalize(scn);
      E.history = [];
      E.sel = null;
    },

    snapshot() {
      E.history.push(JSON.stringify(E.s));
      if (E.history.length > 60) E.history.shift();
    },

    /** 값이 바뀔 때마다 호출. structural=true 면 화면을 다시 그림 */
    changed(structural) {
      try { localStorage.setItem(DRAFT, JSON.stringify(E.s)); } catch (e) { /* 무시 */ }
      clearTimeout(E.timer);
      E.timer = setTimeout(E.status, 250);
      if (structural) E.render();
    },

    /** 구조 변경 전에 부르는 도우미: 되돌리기 저장 후 fn 실행 */
    act(fn) {
      E.snapshot();
      fn();
      E.changed(true);
    },

    undo() {
      const prev = E.history.pop();
      if (!prev) return LG.UI.toast("더 되돌릴 수 없어요");
      E.s = JSON.parse(prev);
      E.changed(true);
    },

    clean() {
      // 저장/내보내기용: 빈 값 정리
      const s = S_.clone(E.s);
      for (const t of s.board) for (const k of ["text", "hint", "label"]) if (t[k] === "") delete t[k];
      return s;
    },

    status() {
      const box = document.getElementById("ed-status");
      if (!box) return null;
      const { errors, warnings } = S_.validate(E.s);
      box.innerHTML = "";
      const head = h("summary", {}, errors.length ? `✖ 오류 ${errors.length}개` : "✔ 오류 없음", warnings.length ? ` · ⚠ 주의 ${warnings.length}개` : "", errors.length + warnings.length ? " (눌러서 보기)" : "");
      head.className = errors.length ? "err" : "ok";
      box.append(h("details", { open: errors.length > 0 && errors.length < 6 }, head,
        errors.map((e) => h("div", { class: "err" }, "✖ " + e)),
        warnings.map((w) => h("div", { class: "warn" }, "⚠ " + w))));
      return errors.length ? null : E.clean();
    },

    render() {
      const tabs = document.getElementById("ed-tabs");
      const panel = document.getElementById("ed-panel");
      tabs.innerHTML = "";
      for (const [id, name] of TABS) {
        const count = { board: E.s.board.length, events: E.s.events.length, enemies: E.s.enemies.length, skills: E.s.skills.length, careers: E.s.careers.length, endings: E.s.endings.length, titles: E.s.titles.length }[id];
        tabs.append(h("button", { class: `tab ${E.tab === id ? "sel" : ""}`, onclick: () => { E.tab = id; E.render(); } }, name, count !== undefined ? h("span", { class: "cnt" }, count) : null));
      }
      panel.innerHTML = "";
      ({ info: tabInfo, board: tabBoard, events: tabEvents, enemies: tabEnemies, skills: tabSkills, careers: tabCareers, endings: tabEndings, titles: tabTitles, json: tabJson })[E.tab](panel);
      E.status();
    },
  };

  /* ---------- 공통 도우미 ---------- */

  const opts = {
    skills: () => E.s.skills.map((x) => [x.id, `${x.name} (${S_.SKILL_KINDS[x.kind]})`]),
    careers: () => E.s.careers.map((x) => [x.id, x.name]),
    enemies: () => E.s.enemies.map((x) => [x.id, x.name]),
    events: () => E.s.events.map((x) => [x.id, x.title]),
    tiles: () => E.s.board.map((x) => [x.id, `${x.label || S_.TILE_TYPES[x.type]} (${x.id})`]),
    endings: () => E.s.endings.map((x) => [x.id, x.title]),
  };

  function newId(prefix, list) {
    let n = list.length + 1;
    while (list.some((x) => x.id === `${prefix}${n}`)) n++;
    return `${prefix}${n}`;
  }

  function field(label, input, help) {
    return h("label", { class: "fld" }, h("span", { class: "flbl" }, label), input, help ? h("span", { class: "fhelp" }, help) : null);
  }

  function fText(obj, key, label, help, structural) {
    return field(label, h("input", { value: obj[key] ?? "", oninput: (e) => { obj[key] = e.target.value; E.changed(false); }, onchange: () => structural && E.changed(true) }), help);
  }

  function fArea(obj, key, label, help) {
    return field(label, h("textarea", { rows: 3, oninput: (e) => { obj[key] = e.target.value; E.changed(false); } }, obj[key] ?? ""), help);
  }

  function fNum(obj, key, label, help) {
    return field(label, h("input", { type: "number", inputmode: "numeric", value: obj[key] ?? 0, oninput: (e) => { obj[key] = e.target.value === "" ? 0 : Number(e.target.value); E.changed(false); } }), help);
  }

  function fSelect(obj, key, label, options, help, onPick) {
    return field(label, h("select", { onchange: (e) => { E.snapshot(); obj[key] = e.target.value; onPick ? onPick(e.target.value) : null; E.changed(true); } },
      options.map(([v, l]) => h("option", { value: v, selected: obj[key] === v }, l))), help);
  }

  function fCheck(obj, key, label, help) {
    return h("label", { class: "fld check" }, h("input", { type: "checkbox", checked: !!obj[key], onchange: (e) => { obj[key] = e.target.checked; if (!obj[key]) delete obj[key]; E.changed(false); } }), h("span", {}, label), help ? h("span", { class: "fhelp" }, help) : null);
  }

  function fPair(obj, key, label, help) {
    obj[key] = obj[key] || [1, 6];
    const inp = (i) => h("input", { type: "number", inputmode: "numeric", value: obj[key][i], oninput: (e) => { obj[key][i] = Number(e.target.value); E.changed(false); } });
    return field(label, h("div", { class: "pair" }, inp(0), h("span", {}, "~"), inp(1)), help);
  }

  /** 여러 개 고르기 (탭하면 켜고 끄는 칩) */
  function fChips(obj, key, label, options, help, allowRepeat) {
    obj[key] = obj[key] || [];
    const list = obj[key];
    const wrap = h("div", { class: "chips" });
    if (!options.length) wrap.append(h("span", { class: "muted" }, "먼저 해당 탭에서 항목을 만드세요"));
    for (const [v, l] of options) {
      const n = list.filter((x) => x === v).length;
      wrap.append(h("button", { type: "button", class: `chip ${n ? "on" : ""}`, onclick: () => {
        E.act(() => {
          if (allowRepeat) list.push(v);
          else if (n) list.splice(list.indexOf(v), 1);
          else list.push(v);
        });
      } }, l, allowRepeat && n > 1 ? ` ×${n}` : ""));
      if (allowRepeat && n) wrap.append(h("button", { type: "button", class: "chip minus", title: "하나 빼기", onclick: () => E.act(() => list.splice(list.indexOf(v), 1)) }, "−"));
    }
    return field(label, wrap, help);
  }

  /** 글자 입력 창 (브라우저 prompt 대신). 취소하면 null */
  function askText(title, text, value, maxlength) {
    return new Promise((resolve) => {
      const modal = document.getElementById("modal");
      const prev = LG.UI.keyHandler;
      const done = (v) => { modal.classList.remove("open"); LG.UI.keyHandler = prev; resolve(v); };
      const input = h("input", { class: "ask-input", value, maxlength, enterkeyhint: "done" });
      const form = h("form", { class: "modal-box", onsubmit: (e) => { e.preventDefault(); done(input.value); } },
        h("h2", {}, title), h("p", { class: "modal-text" }, text), input,
        h("div", { class: "options" }, h("button", { class: "opt primary", type: "submit" }, "확인"), h("button", { class: "opt", type: "button", onclick: () => done(null) }, "취소")));
      modal.innerHTML = "";
      modal.append(form);
      modal.classList.add("open");
      LG.UI.keyHandler = (e) => { if (e.key === "Escape") { done(null); return true; } return false; };
      setTimeout(() => { input.focus(); input.select(); }, 50);
    });
  }

  /** 칸 id 를 바꾸고 모든 참조(next, goto 효과)를 함께 고침 */
  function renameTile(oldId, newId) {
    const fixEffects = (list) => (list || []).forEach((ef) => {
      if (ef.type === "goto" && ef.value === oldId) ef.value = newId;
      if (ef.type === "random") (ef.options || []).forEach((o) => fixEffects(o.effects));
    });
    for (const t of E.s.board) {
      if (t.id === oldId) t.id = newId;
      t.next = t.next.map((n) => (n === oldId ? newId : n));
      fixEffects(t.effects);
    }
    for (const ev of E.s.events) { fixEffects(ev.effects); (ev.choices || []).forEach((c) => fixEffects(c.effects)); }
    for (const en of E.s.enemies) fixEffects(en.reward && en.reward.effects);
  }

  /** 항목 카드: 접고 펼치기 + 복제/삭제/순서 */
  function itemCard(list, i, title, body, onDelete) {
    const it = list[i];
    const key = `${E.tab}:${it.id}`;
    const open = E.openCards.has(key);
    return h("div", { class: `icard ${open ? "open" : ""}` },
      h("div", { class: "ihead", onclick: () => { open ? E.openCards.delete(key) : E.openCards.add(key); E.render(); } },
        h("span", { class: "ititle" }, title), h("span", { class: "iarrow" }, open ? "▲" : "▼")),
      open ? h("div", { class: "ibody" }, body(),
        h("div", { class: "iacts" },
          h("button", { class: "btn small", disabled: i === 0, onclick: () => E.act(() => list.splice(i - 1, 0, list.splice(i, 1)[0])) }, "▲ 위로"),
          h("button", { class: "btn small", disabled: i === list.length - 1, onclick: () => E.act(() => list.splice(i + 1, 0, list.splice(i, 1)[0])) }, "▼ 아래로"),
          h("button", { class: "btn small", onclick: () => E.act(() => { const c = S_.clone(it); c.id = newId(it.id.replace(/\d+$/, ""), list); list.splice(i + 1, 0, c); E.openCards.add(`${E.tab}:${c.id}`); }) }, "⧉ 복제"),
          h("button", { class: "btn small danger", onclick: () => E.act(() => { list.splice(i, 1); onDelete && onDelete(it); }) }, "🗑 삭제"))) : null);
  }
  E.openCards = new Set();

  function listTab(panel, key, intro, addLabel, make, title, body, onDelete) {
    const list = E.s[key];
    panel.append(h("p", { class: "muted intro" }, intro));
    list.forEach((it, i) => panel.append(itemCard(list, i, title(it), () => body(it), onDelete)));
    panel.append(h("button", { class: "btn add", onclick: () => E.act(() => { const it = make(); list.push(it); E.openCards.add(`${E.tab}:${it.id}`); }) }, "＋ " + addLabel));
  }

  /* ---------- 효과 / 조건 편집기 ---------- */

  function effectsEditor(list, label = "효과") {
    const box = h("div", { class: "subed" }, h("div", { class: "sublbl" }, label));
    list.forEach((ef, i) => {
      const row = h("div", { class: "subrow" });
      row.append(h("select", { onchange: (e) => E.act(() => { list[i] = defaultEffect(e.target.value); }) },
        Object.entries(EFFECT_LABEL).map(([v, l]) => h("option", { value: v, selected: ef.type === v }, l))));
      row.append(effectValue(ef));
      row.append(h("button", { class: "btn small danger", onclick: () => E.act(() => list.splice(i, 1)) }, "✕"));
      box.append(row);
      if (ef.type === "random") {
        ef.options = ef.options || [];
        ef.options.forEach((o, k) => {
          box.append(h("div", { class: "nested" },
            h("div", { class: "subrow" },
              h("span", { class: "muted" }, `결과 ${k + 1}`),
              h("input", { class: "w60", type: "number", value: o.weight || 1, title: "확률 가중치", oninput: (e) => { o.weight = Number(e.target.value) || 1; E.changed(false); } }),
              h("input", { placeholder: "나올 때 보여줄 글", value: o.text || "", oninput: (e) => { o.text = e.target.value; E.changed(false); } }),
              h("button", { class: "btn small danger", onclick: () => E.act(() => ef.options.splice(k, 1)) }, "✕")),
            effectsEditor(o.effects = o.effects || [], "이 결과의 효과")));
        });
        box.append(h("button", { class: "btn small", onclick: () => E.act(() => ef.options.push({ weight: 1, text: "", effects: [] })) }, "＋ 결과 추가"));
      }
    });
    box.append(h("button", { class: "btn small", onclick: () => E.act(() => list.push(defaultEffect("money"))) }, "＋ 효과 추가"));
    return box;
  }

  function defaultEffect(type) {
    const first = (o) => (o()[0] || [""])[0];
    switch (type) {
      case "skill_add": case "skill_remove": return { type, value: first(opts.skills) };
      case "career": return { type, value: first(opts.careers) };
      case "combat": return { type, enemies: E.s.enemies[0] ? [E.s.enemies[0].id] : [] };
      case "goto": return { type, value: first(opts.tiles) };
      case "event": return { type, value: first(opts.events) };
      case "flag": case "unflag": return { type, value: "flag-name" };
      case "log": return { type, value: "" };
      case "random": return { type, options: [{ weight: 1, text: "", effects: [] }, { weight: 1, text: "", effects: [] }] };
      case "move": case "salary": return { type, value: 1 };
      default: return { type, value: 100 };
    }
  }

  function selectInput(options, value, onPick) {
    return h("select", { onchange: (e) => { E.snapshot(); onPick(e.target.value); E.changed(false); } },
      options.length ? options.map(([v, l]) => h("option", { value: v, selected: v === value }, l)) : h("option", { value: "" }, "(없음)"));
  }

  function effectValue(ef) {
    const num = () => h("input", { class: "w90", type: "number", inputmode: "numeric", value: ef.value ?? 0, oninput: (e) => { ef.value = Number(e.target.value); E.changed(false); } });
    const txt = (ph) => h("input", { placeholder: ph, value: ef.value ?? "", oninput: (e) => { ef.value = e.target.value; E.changed(false); } });
    switch (ef.type) {
      case "skill_add": case "skill_remove": return selectInput(opts.skills(), ef.value, (v) => (ef.value = v));
      case "career": return selectInput(opts.careers(), ef.value, (v) => (ef.value = v));
      case "goto": return selectInput(opts.tiles(), ef.value, (v) => (ef.value = v));
      case "event": return selectInput(opts.events(), ef.value, (v) => (ef.value = v));
      case "combat": {
        ef.enemies = ef.enemies || [];
        return h("div", { class: "chips inline" }, opts.enemies().map(([v, l]) => {
          const n = ef.enemies.filter((x) => x === v).length;
          return h("button", { type: "button", class: `chip ${n ? "on" : ""}`, onclick: () => E.act(() => (n ? ef.enemies.splice(ef.enemies.indexOf(v), 1) : ef.enemies.push(v))) }, l);
        }));
      }
      case "flag": case "unflag": return txt("플래그 이름 (예: met-boss)");
      case "log": return txt("기록할 글");
      case "random": return h("span", { class: "muted" }, "아래에 결과를 추가하세요");
      default: return num();
    }
  }

  function condEditor(list, label = "조건 (모두 만족해야 함)") {
    const box = h("div", { class: "subed" }, h("div", { class: "sublbl" }, label));
    list.forEach((c, i) => {
      const kind = Object.keys(COND_LABEL).find((k) => k !== "stat" && c[k] !== undefined) || "stat";
      const row = h("div", { class: "subrow" });
      row.append(h("select", { onchange: (e) => E.act(() => { list[i] = defaultCond(e.target.value); }) },
        Object.entries(COND_LABEL).map(([v, l]) => h("option", { value: v, selected: kind === v }, l))));
      if (kind === "stat") {
        row.append(selectInput(Object.entries(STAT_LABEL), c.stat, (v) => (c.stat = v)));
        row.append(selectInput(S_.OPS.map((o) => [o, o]), c.op, (v) => (c.op = v)));
        row.append(h("input", { class: "w90", type: "number", value: c.value ?? 0, oninput: (e) => { c.value = Number(e.target.value); E.changed(false); } }));
      } else if (kind === "flag" || kind === "notFlag") {
        row.append(h("input", { placeholder: "플래그 이름", value: c[kind], oninput: (e) => { c[kind] = e.target.value; E.changed(false); } }));
      } else if (kind === "career") row.append(selectInput(opts.careers(), c.career, (v) => (c.career = v)));
      else if (kind === "hasSkill") row.append(selectInput(opts.skills(), c.hasSkill, (v) => (c.hasSkill = v)));
      else if (kind === "ending") row.append(selectInput(opts.endings(), c.ending, (v) => (c.ending = v)));
      else if (kind === "grade") row.append(selectInput(S_.GRADES.map(([g]) => [g, g + "등급"]), c.grade, (v) => (c.grade = v)));
      row.append(h("button", { class: "btn small danger", onclick: () => E.act(() => list.splice(i, 1)) }, "✕"));
      box.append(row);
    });
    box.append(h("button", { class: "btn small", onclick: () => E.act(() => list.push(defaultCond("stat"))) }, "＋ 조건 추가"));
    return box;
  }

  function defaultCond(kind) {
    switch (kind) {
      case "flag": case "notFlag": return { [kind]: "flag-name" };
      case "career": return { career: (opts.careers()[0] || [""])[0] };
      case "hasSkill": return { hasSkill: (opts.skills()[0] || [""])[0] };
      case "ending": return { ending: (opts.endings()[0] || [""])[0] };
      case "grade": return { grade: "S" };
      default: return { stat: "money", op: ">=", value: 5000 };
    }
  }

  /* ---------- 탭: 기본 정보 ---------- */

  function tabInfo(p) {
    const s = E.s, st = s.settings, c = st.combat;
    p.append(h("div", { class: "fgrid" },
      fText(s, "title", "제목"), fText(s, "author", "작성자"),
      fText(s, "id", "시나리오 id", "영어 소문자·숫자·- (워크샵 파일 이름이 됩니다)"), fText(s, "version", "버전"),
    ), fArea(s, "description", "설명", "워크샵 목록에 보입니다"),
    field("태그 (쉼표로 구분)", h("input", { value: s.tags.join(", "), oninput: (e) => { s.tags = e.target.value.split(",").map((t) => t.trim()).filter(Boolean); E.changed(false); } })),
    h("h4", {}, "시작 조건"),
    h("div", { class: "fgrid" },
      fText(st, "currency", "화폐 단위"), fNum(st, "startMoney", "시작 돈"), fNum(st, "startHp", "시작 HP"), fNum(st, "startSanity", "시작 정신력"),
      fPair(st, "spinner", "룰렛 범위")),
    fChips(st, "startSkills", "처음부터 가진 스킬", opts.skills()),
    h("details", { class: "adv" }, h("summary", {}, "전투 규칙 세부 설정"),
      h("div", { class: "fgrid" },
        fNum(c, "clashWinSanity", "합 승리 시 정신력"), fNum(c, "clashLoseSanity", "합 패배 시 정신력"), fNum(c, "killSanity", "처치 시 정신력"),
        fNum(c, "choicesPerDie", "주사위당 스킬 선택지 수"), fNum(c, "defeatMoneyLossPercent", "패배 시 잃는 돈 %"), fNum(c, "defeatHpRestorePercent", "패배 후 회복 HP %"),
        fNum(c, "sanityMin", "정신력 최저 (패닉)"), fNum(c, "sanityMax", "정신력 최고"))));
  }

  /* ---------- 탭: 보드 ---------- */

  function tabBoard(p) {
    const s = E.s;
    const hasXY = s.board.every((t) => typeof t.x === "number");
    p.append(h("p", { class: "muted intro" }, "칸을 눌러 고르고 아래에서 편집하세요. '다음 칸 추가'로 길을 이어가고, '갈림길 만들기'로 길을 나눌 수 있어요."));
    const boardBox = h("div", { class: "board-wrap ed-board" });
    p.append(boardBox);
    LG.UI.renderBoard(boardBox, s);
    const bh = boardBox.querySelector(".board");
    if (bh) boardBox.style.height = Math.min(parseInt(bh.style.height, 10) + 4, window.innerWidth < 700 ? 260 : 340) + "px";
    boardBox.querySelectorAll(".tile").forEach((el) => {
      if (el.dataset.id === E.sel) el.classList.add("selected");
      el.addEventListener("click", () => { E.sel = el.dataset.id; E.render(); });
    });
    requestAnimationFrame(() => { const el = boardBox.querySelector(".tile.selected"); if (el) el.scrollIntoView({ block: "nearest", inline: "center" }); });

    const t = s.board.find((x) => x.id === E.sel);
    if (!t) { p.append(h("p", { class: "hintbox" }, "👆 위 보드에서 칸을 하나 눌러 보세요.")); return; }

    const byId = Object.fromEntries(s.board.map((x) => [x.id, x]));
    const makeTile = (from, dx, dy) => {
      const nt = { id: newId("t", s.board), type: "blank", label: "", next: [] };
      if (hasXY) {
        let x = from.x + dx, y = from.y + dy;
        while (s.board.some((o) => o.x === x && o.y === y)) y++;
        nt.x = x; nt.y = y;
      }
      return nt;
    };

    p.append(h("div", { class: "tile-acts" },
      h("button", { class: "btn", onclick: async () => {
        const v = await askText("칸 이름 바꾸기", `"${t.label || S_.TILE_TYPES[t.type]}" 칸의 새 이름`, t.label || "", 20);
        if (v !== null) E.act(() => { t.label = v.trim(); });
      } }, "✏ 이름 바꾸기"),
      h("button", { class: "btn primary", disabled: t.type === "end", onclick: () => E.act(() => {
        const nt = makeTile(t, 1, 0);
        nt.next = t.next.slice();
        t.next = [nt.id];
        s.board.push(nt); E.sel = nt.id;
      }) }, "＋ 다음 칸 추가"),
      h("button", { class: "btn", disabled: t.type === "end" || !t.next.length, onclick: () => E.act(() => {
        const nt = makeTile(t, 1, 1);
        nt.next = [t.next[0]];
        t.next.push(nt.id);
        if (t.type === "blank") { t.type = "branch"; t.stop = true; t.label = t.label || "갈림길"; }
        s.board.push(nt); E.sel = nt.id;
      }) }, "🔀 갈림길 만들기"),
      h("button", { class: "btn danger", disabled: t.type === "start", onclick: () => E.act(() => {
        for (const o of s.board) if (o.next.includes(t.id)) o.next = [...new Set(o.next.flatMap((n) => (n === t.id ? t.next : [n])))];
        s.board.splice(s.board.indexOf(t), 1);
        E.sel = null;
      }) }, "🗑 이 칸 삭제"),
    ));

    const typeOpts = Object.entries(S_.TILE_TYPES).filter(([k]) => k !== "start" || t.type === "start");
    const body = h("div", { class: "tile-form" },
      h("div", { class: "fgrid" },
        fSelect(t, "type", "칸 종류", typeOpts, null, (v) => {
          if (v === "event" && !t.event) t.event = (opts.events()[0] || [""])[0];
          if (v === "combat" && !t.enemies) t.enemies = E.s.enemies[0] ? [E.s.enemies[0].id] : [];
          if (v === "money" && t.value === undefined) t.value = 500;
          if (v === "branch") t.stop = true;
        }),
        field("칸 이름", h("input", { value: t.label || "", maxlength: 20, placeholder: S_.TILE_TYPES[t.type],
          oninput: (e) => { t.label = e.target.value; E.changed(false); const el = boardBox.querySelector(`.tile[data-id="${CSS.escape(t.id)}"] .lbl`); if (el) el.textContent = t.label || S_.TILE_TYPES[t.type]; } }), "보드에 보이는 짧은 이름 (입력하는 대로 바뀌어요)")),
      fText(t, "text", "설명", "도착했을 때 기록에 나오는 글 (선택)"));

    if (t.type === "event") body.append(fSelect(t, "event", "이벤트", opts.events(), "이벤트 탭에서 만든 이벤트"));
    if (t.type === "random") body.append(fChips(t, "pool", "나올 수 있는 이벤트", opts.events(), "비워두면 모든 이벤트 중 하나"));
    if (t.type === "combat") body.append(fChips(t, "enemies", "나오는 적 (여러 번 누르면 여러 마리)", opts.enemies(), null, true));
    if (t.type === "career") body.append(fChips(t, "careers", "고를 수 있는 직업", opts.careers(), "비워두면 모든 직업"));
    if (t.type === "money") body.append(fNum(t, "value", "돈 (마이너스면 잃음)"));
    if (t.type === "payday") body.append(fNum(t, "bonus", "추가 보너스 (선택)"));
    if (t.type === "end") body.append(fNum(t, "bonus", "은퇴 자금"));

    if (t.next.length > 1 || t.type === "branch") {
      body.append(h("div", { class: "subed" }, h("div", { class: "sublbl" }, "갈림길 선택지 — 고를 때 보이는 설명은 각 다음 칸의 '선택지 설명'에 적어요"),
        t.next.map((n) => byId[n] ? h("div", { class: "subrow" }, `→ ${byId[n].label || byId[n].id}`, h("input", { placeholder: "선택지 설명", value: byId[n].hint || "", oninput: (e) => { byId[n].hint = e.target.value; E.changed(false); } })) : null)));
    }
    body.append(fChips(t, "next", "다음 칸으로 연결", opts.tiles().filter(([v]) => v !== t.id), "여러 개 고르면 갈림길이 됩니다"));
    body.append(fCheck(t, "stop", "지나가지 못하고 반드시 멈춤"));
    body.append(h("details", { class: "adv" }, h("summary", {}, "도착 시 추가 효과"), effectsEditor(t.effects = t.effects || [])));
    if (hasXY) body.append(h("div", { class: "fgrid" }, fNum(t, "x", "가로 위치"), fNum(t, "y", "세로 위치")));
    body.append(h("details", { class: "adv" }, h("summary", {}, `칸 id 바꾸기 (지금: ${t.id})`),
      h("p", { class: "fhelp" }, "id 는 내부에서 칸을 구분하는 이름이에요. 바꾸면 이 칸으로 이어진 길과 '칸으로 이동' 효과도 자동으로 함께 바뀌어요."),
      h("button", { class: "btn small", onclick: async () => {
        const v = await askText("칸 id 바꾸기", "영어 소문자·숫자·-·_ 만 쓸 수 있어요", t.id, 40);
        if (v === null || v === t.id) return;
        if (!/^[a-z0-9][a-z0-9-_]*$/.test(v)) return LG.Platform.alert("쓸 수 없는 id", "영어 소문자·숫자·-·_ 만 쓸 수 있어요.");
        if (s.board.some((o) => o.id === v)) return LG.Platform.alert("이미 있는 id", `"${v}" 칸이 이미 있어요.`);
        E.act(() => { renameTile(t.id, v); E.sel = v; });
      } }, "id 바꾸기")));
    p.append(body);
    p.append(h("div", { class: "row" },
      h("button", { class: "btn small", onclick: () => E.act(() => { for (const o of s.board) { delete o.x; delete o.y; } }) }, "자동 배치로 바꾸기"),
      !hasXY ? h("button", { class: "btn small", onclick: () => E.act(() => { const pos = LG.UI.layout(s); for (const o of s.board) { o.x = pos[o.id].x; o.y = pos[o.id].y; } }) }, "직접 배치로 바꾸기 (좌표 고정)") : null));
  }

  /* ---------- 탭: 이벤트 ---------- */

  function tabEvents(p) {
    listTab(p, "events", "이벤트는 '이벤트 칸'이나 '무작위 이벤트 칸'에서 일어나요. 선택지마다 조건과 효과를 정할 수 있어요.", "이벤트 추가",
      () => ({ id: newId("ev", E.s.events), title: "새 이벤트", text: "무슨 일이 일어났다.", choices: [{ label: "선택 1", effects: [] }, { label: "선택 2", effects: [] }] }),
      (ev) => `📜 ${ev.title}`,
      (ev) => {
        ev.choices = ev.choices || [];
        const wrap = h("div", {},
          fText(ev, "title", "제목", null, true), fArea(ev, "text", "본문"),
          fCheck(ev, "minor", "사소한 이벤트", "인생 카드 타임라인에 남기지 않음"),
          h("details", { class: "adv" }, h("summary", {}, "열리자마자 적용되는 효과"), effectsEditor(ev.effects = ev.effects || [])));
        ev.choices.forEach((ch, i) => {
          ch.effects = ch.effects || [];
          wrap.append(h("div", { class: "choice" },
            h("div", { class: "subrow" }, h("b", {}, `선택지 ${i + 1}`),
              h("input", { value: ch.label, placeholder: "버튼 글", oninput: (e) => { ch.label = e.target.value; E.changed(false); } }),
              h("button", { class: "btn small danger", onclick: () => E.act(() => ev.choices.splice(i, 1)) }, "✕")),
            effectsEditor(ch.effects),
            h("details", { class: "adv" }, h("summary", {}, `조건${ch.requires && ch.requires.length ? ` (${ch.requires.length})` : ""} · 결과 글`),
              condEditor(ch.requires = ch.requires || [], "이 선택지를 고를 수 있는 조건"),
              fArea(ch, "text", "고른 뒤 보여줄 글 (선택)"))));
        });
        wrap.append(h("button", { class: "btn small", onclick: () => E.act(() => ev.choices.push({ label: `선택 ${ev.choices.length + 1}`, effects: [] })) }, "＋ 선택지 추가"));
        return wrap;
      });
  }

  /* ---------- 탭: 적 ---------- */

  function tabEnemies(p) {
    listTab(p, "enemies", "전투 칸이나 '전투' 효과에서 나오는 적이에요. 스킬은 스킬 탭에서 만든 것 중에 골라요.", "적 추가",
      () => ({ id: newId("en", E.s.enemies), name: "새 적", hp: 40, speed: [2, 5], dice: 1, skills: E.s.skills[0] ? [E.s.skills[0].id] : [], resist: { slash: 1, pierce: 1, blunt: 1 }, reward: { money: 300 } }),
      (en) => `⚔ ${en.name} · HP ${en.hp}`,
      (en) => {
        en.resist = en.resist || {};
        en.reward = en.reward || {};
        return h("div", {},
          h("div", { class: "fgrid" }, fText(en, "name", "이름", null, true), fNum(en, "hp", "HP"), fPair(en, "speed", "속도"), fNum(en, "dice", "속도 주사위 수", "턴당 행동 횟수"), fNum(en, "sanity", "정신력")),
          fChips(en, "skills", "쓰는 스킬", opts.skills()),
          h("div", { class: "fgrid" },
            ...Object.entries(S_.DAMAGE_TYPES).map(([k, l]) => { if (en.resist[k] === undefined) en.resist[k] = 1; return fNum(en.resist, k, `${l} 받는 배율`, "1 = 보통, 0.5 = 반감, 2 = 약점"); }),
            fNum(en.reward, "money", "보상 돈")),
          h("details", { class: "adv" }, h("summary", {}, "보상 효과 (플래그 등)"), effectsEditor(en.reward.effects = en.reward.effects || [], "이기면")));
      });
  }

  /* ---------- 탭: 스킬 ---------- */

  function tabSkills(p) {
    listTab(p, "skills", "위력 = 기본 위력 + 앞면 코인 수 × 코인 위력. 코인이 많을수록 합에 강하고, 코인 위력이 클수록 한 방이 커요.", "스킬 추가",
      () => ({ id: newId("sk", E.s.skills), name: "새 스킬", kind: "attack", type: "slash", base: 4, coins: 2, coinPower: 3 }),
      (sk) => `${{ attack: "⚔", guard: "🛡", evade: "💨" }[sk.kind]} ${sk.name} · ${sk.base} ${sk.coinPower >= 0 ? "+" : ""}${sk.coinPower}×${sk.coins}`,
      (sk) => h("div", {},
        h("div", { class: "fgrid" },
          fText(sk, "name", "이름", null, true),
          fSelect(sk, "kind", "종류", Object.entries(S_.SKILL_KINDS)),
          fSelect(sk, "type", "피해 유형", Object.entries(S_.DAMAGE_TYPES)),
          fNum(sk, "base", "기본 위력"), fNum(sk, "coins", "코인 수", "1~10"), fNum(sk, "coinPower", "코인 위력", "음수 가능")),
        fText(sk, "desc", "설명"),
        h("div", { class: "fhelp" }, `최소 ${sk.base + Math.min(0, sk.coinPower * sk.coins)} · 최대 ${sk.base + Math.max(0, sk.coinPower * sk.coins)} · 평균 ${(sk.base + sk.coinPower * sk.coins / 2).toFixed(1)}`)),
      (sk) => {
        for (const c of E.s.careers) c.skills = c.skills.filter((x) => x !== sk.id);
        for (const e of E.s.enemies) e.skills = (e.skills || []).filter((x) => x !== sk.id);
        E.s.settings.startSkills = E.s.settings.startSkills.filter((x) => x !== sk.id);
      });
  }

  /* ---------- 탭: 직업 ---------- */

  function tabCareers(p) {
    listTab(p, "careers", "직업은 월급과 전투 스킬을 정해요. 직업 칸에서 고르거나 '직업 바꾸기' 효과로 얻어요.", "직업 추가",
      () => ({ id: newId("job", E.s.careers), name: "새 직업", salary: 300, skills: [], speed: [2, 6], dice: 1 }),
      (c) => `💼 ${c.name} · 월급 ${c.salary}`,
      (c) => h("div", {},
        h("div", { class: "fgrid" }, fText(c, "name", "이름", null, true), fNum(c, "salary", "월급"), fPair(c, "speed", "속도"), fNum(c, "dice", "속도 주사위 수", "2 이상이면 턴당 여러 번 행동"), fNum(c, "hp", "최대 HP (0 = 그대로)")),
        fText(c, "desc", "설명"),
        fChips(c, "skills", "전투 스킬", opts.skills()),
        h("details", { class: "adv" }, h("summary", {}, `고를 수 있는 조건${c.requires && c.requires.length ? ` (${c.requires.length})` : ""}`), condEditor(c.requires = c.requires || []))));
  }

  /* ---------- 탭: 엔딩 ---------- */

  function tabEndings(p) {
    listTab(p, "endings", "은퇴할 때 위에서부터 조건을 모두 만족하는 첫 번째 엔딩을 받아요. 맨 아래에는 조건 없는 기본 엔딩을 두세요.", "엔딩 추가",
      () => ({ id: newId("end", E.s.endings), title: "새 엔딩", text: "", score: 0, conditions: [] }),
      (en) => `🏁 ${en.title}${en.conditions && en.conditions.length ? "" : " (기본)"}`,
      (en) => h("div", {}, fText(en, "title", "제목", null, true), fArea(en, "text", "엔딩 글"), fNum(en, "score", "보너스 점수"), condEditor(en.conditions = en.conditions || [])));
  }

  /* ---------- 탭: 칭호 ---------- */

  function tabTitles(p) {
    listTab(p, "titles", "이 시나리오에서만 얻는 칭호예요. 은퇴할 때 조건을 만족하면 얻고, 영구 저장돼요.", "칭호 추가",
      () => ({ id: newId("title", E.s.titles), name: "새 칭호", desc: "", rarity: "rare", conditions: [] }),
      (t) => `🎖 ${t.name} · ${S_.RARITIES[t.rarity || "common"]}`,
      (t) => h("div", {}, h("div", { class: "fgrid" }, fText(t, "name", "이름", null, true), fSelect(t, "rarity", "희귀도", Object.entries(S_.RARITIES))), fText(t, "desc", "설명"), condEditor(t.conditions = t.conditions || [])));
  }

  /* ---------- 탭: JSON ---------- */

  function tabJson(p) {
    const ta = h("textarea", { class: "json", spellcheck: "false" }, JSON.stringify(E.clean(), null, 2));
    const msg = h("div", { class: "muted" }, "직접 고친 뒤 '적용'을 누르세요.");
    p.append(msg, ta, h("div", { class: "row" },
      h("button", { class: "btn primary", onclick: () => {
        try { const s = JSON.parse(ta.value); E.snapshot(); E.s = S_.normalize(s); E.changed(true); LG.UI.toast("적용했어요"); }
        catch (e) { msg.textContent = "JSON 오류: " + e.message; msg.className = "err"; }
      } }, "적용"),
      h("button", { class: "btn", onclick: async () => { try { await navigator.clipboard.writeText(ta.value); LG.UI.toast("복사했어요"); } catch (e) { LG.UI.toast("복사할 수 없어요"); } } }, "복사")));
  }

  LG.Editor = E;
})();
