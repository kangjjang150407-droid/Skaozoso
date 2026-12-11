/* 메뉴 · 설정 · 워크샵 · 에디터 · 칭호 화면 */
(function () {
  const LG = window.LG;
  const { UI, h } = LG;
  const $ = (s) => document.querySelector(s);

  /* ---------- 메뉴 ---------- */
  function menu() {
    UI.show("screen-menu");
    const eq = LG.Titles.equippedName();
    $("#menu-profile").textContent = eq ? `장착 칭호: 「${eq}」` : "칭호를 모아 이름 앞에 달아보세요";
    UI.keyHandler = (e) => {
      const map = { 1: setup, 2: workshop, 3: () => editor(), 4: titles, 5: help };
      if (map[e.key]) { map[e.key](); return true; }
      return false;
    };
  }

  /* ---------- 게임 준비 (1인용) ---------- */
  const setupState = { scenarioId: null, name: localStorage.getItem("lg.name") || "나", title: null };

  function setup(preselect) {
    UI.show("screen-setup");
    if (preselect) setupState.scenarioId = preselect;
    const list = LG.Library.all();
    if (!list.find((x) => x.scenario.id === setupState.scenarioId)) setupState.scenarioId = list[0] && list[0].scenario.id;
    const profile = LG.Titles.loadProfile();
    if (setupState.title === null) setupState.title = LG.Titles.equippedName();

    const scBox = $("#setup-scenarios");
    scBox.innerHTML = "";
    for (const { scenario: s, source } of list) {
      scBox.append(h("button", { class: `scard ${s.id === setupState.scenarioId ? "sel" : ""}`, onclick: () => { setupState.scenarioId = s.id; setup(); } },
        h("div", { class: "stitle" }, s.title), h("div", { class: "smeta" }, `${s.author || "익명"} · ${source} · v${s.version || "1.0.0"}`),
        h("div", { class: "sdesc" }, s.description || "")));
    }

    const titleNames = Object.values(profile.titles).map((t) => t.name);
    const pBox = $("#setup-players");
    pBox.innerHTML = "";
    pBox.append(h("div", { class: "prow" },
      h("label", {}, "이름 "),
      h("input", { value: setupState.name, maxlength: 12, oninput: (e) => { setupState.name = e.target.value; localStorage.setItem("lg.name", e.target.value); } }),
      h("label", {}, " 칭호 "),
      h("select", { onchange: (e) => (setupState.title = e.target.value) },
        h("option", { value: "" }, "(칭호 없음)"),
        titleNames.map((n) => h("option", { value: n, selected: n === setupState.title }, n)))));
    UI.keyHandler = (e) => { if (e.key === "Enter") { startSelected(); return true; } return false; };
  }

  function startSelected() {
    const s = LG.Library.get(setupState.scenarioId);
    if (!s) return UI.toast("시나리오를 골라 주세요");
    UI.startGame(s, { name: setupState.name.trim() || "나", title: setupState.title || "" });
  }

  /* ---------- 워크샵 ---------- */
  async function workshop() {
    UI.show("screen-workshop");
    renderLocal();
    const box = $("#ws-community");
    box.innerHTML = "불러오는 중…";
    try {
      const cat = await LG.Workshop.fetchCatalog();
      box.innerHTML = "";
      const q = ($("#ws-search").value || "").toLowerCase();
      const items = (cat.scenarios || []).filter((it) => !q || `${it.title} ${it.author} ${(it.tags || []).join(" ")}`.toLowerCase().includes(q));
      if (!items.length) box.append(h("p", { class: "muted" }, "검색 결과가 없습니다."));
      for (const it of items) {
        const installed = LG.Library.has(it.id) || (LG.BUILTIN_SCENARIOS || []).some((b) => b.id === it.id);
        box.append(h("div", { class: "wsitem" },
          h("div", {}, h("div", { class: "stitle" }, it.title), h("div", { class: "smeta" }, `${it.author || "익명"} · v${it.version} · 칸 ${it.tiles} · 전투 ${it.combats} · 칭호 ${it.titles || 0}`),
            h("div", { class: "sdesc" }, it.description || ""), h("div", { class: "tags" }, (it.tags || []).map((t) => h("span", { class: "tag" }, "#" + t)))),
          h("button", { class: "btn", onclick: async (e) => {
            e.target.disabled = true;
            try { const s = await LG.Workshop.fetchScenario(it.file); LG.Workshop.install(s, "워크샵"); UI.toast(`"${s.title}" 구독 완료 (무료)`); workshop(); }
            catch (err) { LG.Platform.alert("구독 실패", err.message); e.target.disabled = false; }
          } }, installed ? "업데이트" : "구독 (무료)")));
      }
    } catch (e) {
      box.innerHTML = "";
      box.append(h("p", { class: "muted" }, `커뮤니티 목록을 불러오지 못했습니다 (${e.message}). 파일을 직접 열었다면 GitHub Pages 주소로 접속하거나 아래 '파일로 가져오기'를 사용하세요.`));
    }
  }

  function renderLocal() {
    const box = $("#ws-local");
    box.innerHTML = "";
    const lib = LG.Library.load();
    const entries = Object.values(lib);
    if (!entries.length) box.append(h("p", { class: "muted" }, "아직 구독하거나 만든 시나리오가 없습니다."));
    for (const { scenario: s, source } of entries) {
      box.append(h("div", { class: "wsitem" },
        h("div", {}, h("div", { class: "stitle" }, s.title), h("div", { class: "smeta" }, `${s.author || "익명"} · ${source}`)),
        h("div", { class: "row" },
          h("button", { class: "btn", onclick: () => setup(s.id) }, "플레이"),
          h("button", { class: "btn", onclick: () => editor(s) }, "편집"),
          h("button", { class: "btn", onclick: () => LG.Workshop.downloadJSON(s) }, "내보내기"),
          h("button", { class: "btn danger", onclick: async () => { if (await LG.Platform.confirm("삭제", `"${s.title}" 을(를) 삭제할까요?`)) { LG.Library.remove(s.id); renderLocal(); } } }, "삭제"))));
    }
  }

  function importFile(file) {
    const r = new FileReader();
    r.onload = () => {
      try { const s = JSON.parse(r.result); LG.Workshop.install(s, "가져옴"); UI.toast(`"${s.title}" 가져오기 완료`); renderLocal(); }
      catch (e) { LG.Platform.alert("가져오기 실패", e.message); }
    };
    r.readAsText(file);
  }

  /* ---------- 에디터 ---------- */
  let edTimer = null;
  function editor(scenario) {
    UI.show("screen-editor");
    const ta = $("#ed-json");
    if (scenario) ta.value = JSON.stringify(scenario, null, 2);
    else if (!ta.value) ta.value = localStorage.getItem("lg.editor.draft") || JSON.stringify(LG.Scenario.emptyScenario(), null, 2);
    edCheck();
  }

  function edParse() {
    try { return JSON.parse($("#ed-json").value); } catch (e) { return { __error: e.message }; }
  }

  function edCheck() {
    const s = edParse();
    const out = $("#ed-status");
    out.innerHTML = "";
    localStorage.setItem("lg.editor.draft", $("#ed-json").value);
    if (s.__error) { out.append(h("div", { class: "err" }, "JSON 문법 오류: " + s.__error)); return null; }
    const { errors, warnings } = LG.Scenario.validate(s);
    if (!errors.length) out.append(h("div", { class: "ok" }, `✔ 오류 없음 — 칸 ${s.board.length} · 이벤트 ${(s.events || []).length} · 적 ${(s.enemies || []).length} · 칭호 ${(s.titles || []).length}`));
    errors.forEach((e) => out.append(h("div", { class: "err" }, "✖ " + e)));
    warnings.forEach((w) => out.append(h("div", { class: "warn" }, "⚠ " + w)));
    try { UI.renderBoard($("#ed-board"), LG.Scenario.normalize(s)); } catch (e) { /* 미리보기 실패 무시 */ }
    return errors.length ? null : s;
  }

  function edInsert(kind) {
    const s = edParse();
    if (s.__error) return LG.Platform.alert("JSON 오류", "먼저 JSON 오류를 고쳐 주세요.");
    const keyMap = { skill: "skills", career: "careers", enemy: "enemies", event: "events", tile: "board", ending: "endings", title: "titles" };
    const key = keyMap[kind];
    s[key] = s[key] || [];
    const t = LG.Scenario.clone(LG.Scenario.TEMPLATES[kind]);
    let n = 1; const baseId = t.id;
    while (s[key].some((x) => x.id === t.id)) t.id = `${baseId}-${++n}`;
    s[key].push(t);
    $("#ed-json").value = JSON.stringify(s, null, 2);
    edCheck();
    UI.toast(`${key} 에 "${t.id}" 추가됨`);
  }

  /* ---------- 칭호 ---------- */
  function titles() {
    UI.show("screen-titles");
    const p = LG.Titles.loadProfile();
    $("#titles-summary").textContent = `플레이 ${p.games || 0}판 · 칭호 ${Object.keys(p.titles).length}개 보유`;
    const box = $("#titles-list");
    box.innerHTML = "";
    const known = LG.Titles.BUILTIN.map((t) => ({ key: LG.Titles.key(t), ...t }));
    for (const [key, t] of Object.entries(p.titles)) if (!known.find((k) => k.key === key)) known.push({ key, ...t });
    for (const t of known) {
      const have = p.titles[t.key];
      box.append(h("div", { class: `titem ${have ? "have" : "locked"} r-${t.rarity || "common"} ${p.equipped === t.key ? "equipped" : ""}` },
        h("div", { class: "tname" }, have ? t.name : "???"),
        h("div", { class: "tdesc" }, t.desc || ""),
        h("div", { class: "tmeta" }, `${LG.Scenario.RARITIES[t.rarity || "common"]}${t.scenario ? ` · ${t.scenario}` : ""}`),
        have ? h("button", { class: "btn small", onclick: () => { LG.Titles.equip(p.equipped === t.key ? null : t.key); titles(); } }, p.equipped === t.key ? "해제" : "장착") : null));
    }
  }

  function help() { UI.show("screen-help"); }

  /* ---------- 연결 ---------- */
  document.addEventListener("click", (e) => {
    const nav = e.target.closest("[data-nav]");
    if (!nav) return;
    ({ menu, setup: () => setup(), workshop, editor: () => editor(), titles, help })[nav.dataset.nav]();
  });

  $("#start-game").onclick = startSelected;
  $("#ws-search").oninput = () => workshop();
  $("#ws-file").onchange = (e) => { if (e.target.files[0]) importFile(e.target.files[0]); e.target.value = ""; };
  $("#ws-url-btn").onclick = async () => {
    const url = $("#ws-url").value.trim();
    if (!url) return;
    try { const s = await LG.Workshop.fetchScenario(url); LG.Workshop.install(s, "URL"); UI.toast(`"${s.title}" 가져오기 완료`); renderLocal(); }
    catch (e) { LG.Platform.alert("가져오기 실패", e.message); }
  };
  $("#ed-json").oninput = () => { clearTimeout(edTimer); edTimer = setTimeout(edCheck, 400); };
  document.querySelectorAll("[data-insert]").forEach((b) => (b.onclick = () => edInsert(b.dataset.insert)));
  $("#ed-new").onclick = async () => { if (await LG.Platform.confirm("새로 만들기", "새 시나리오로 시작할까요? (현재 내용은 사라집니다)")) { $("#ed-json").value = JSON.stringify(LG.Scenario.emptyScenario(), null, 2); edCheck(); } };
  $("#ed-format").onclick = () => { const s = edParse(); if (!s.__error) { $("#ed-json").value = JSON.stringify(s, null, 2); edCheck(); } };
  $("#ed-save").onclick = () => { const s = edCheck(); if (s) { LG.Library.put(s, "내가 만듦"); UI.toast("내 라이브러리에 저장됨"); } };
  $("#ed-test").onclick = () => { const s = edCheck(); if (s) UI.startGame(s, { name: "테스터", title: "제작자" }); };
  $("#ed-export").onclick = () => { const s = edCheck(); if (s) LG.Workshop.downloadJSON(s); };
  $("#ed-upload").onclick = () => { const s = edCheck(); if (s) LG.Workshop.upload(s); };
  $("#ed-load").onchange = (e) => {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader(); r.onload = () => { $("#ed-json").value = r.result; edCheck(); }; r.readAsText(f); e.target.value = "";
  };
  $("#speed-toggle").onclick = () => {
    UI.speed = UI.speed === 1 ? 0.4 : 1;
    localStorage.setItem("lg.speed", UI.speed);
    $("#speed-toggle").textContent = UI.speed === 1 ? "⏩ 빠르게" : "▶ 보통 속도";
  };
  $("#speed-toggle").textContent = UI.speed === 1 ? "⏩ 빠르게" : "▶ 보통 속도";
  $("#quit-game").onclick = async () => { if (await LG.Platform.confirm("그만하기", "게임을 그만두고 메뉴로 갈까요?")) location.reload(); };

  menu();
})();
