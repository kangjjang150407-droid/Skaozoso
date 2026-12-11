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

  /* ---------- 에디터 (폼 방식: js/editor.js) ---------- */
  function editor(scenario) {
    UI.show("screen-editor");
    LG.Editor.open(scenario);
    UI.keyHandler = (e) => { if ((e.ctrlKey || e.metaKey) && e.key === "z") { LG.Editor.undo(); return true; } return false; };
  }

  async function edReady(action) {
    const s = LG.Editor.status();
    if (!s) { await LG.Platform.alert("오류가 있어요", `${action} 전에 화면 위쪽의 빨간 오류를 고쳐 주세요.`); return null; }
    return s;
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
  $("#ed-new").onclick = async () => {
    const i = await UI.choose({ title: "새로 만들기", text: "어떻게 시작할까요? (지금 작업 중인 내용은 사라져요. 필요하면 먼저 저장하세요)",
      options: [{ label: "기본 틀로 시작", hint: "칸 5개짜리 최소 시나리오" }, { label: "예제를 복사해서 시작", hint: "'회색 도시의 하루살이'를 고쳐서 만들기" }, { label: "취소" }] });
    if (i === 0) LG.Editor.load(LG.Scenario.emptyScenario());
    else if (i === 1) { const ex = LG.Scenario.clone((LG.BUILTIN_SCENARIOS || [])[0] || LG.Scenario.emptyScenario()); ex.id = "my-" + ex.id; ex.title += " (내 버전)"; ex.author = ""; LG.Editor.load(ex); }
    else return;
    LG.Editor.changed(true);
  };
  $("#ed-undo").onclick = () => LG.Editor.undo();
  $("#ed-save").onclick = async () => { const s = await edReady("저장"); if (s) { LG.Library.put(s, "내가 만듦"); UI.toast("내 라이브러리에 저장됨"); } };
  $("#ed-test").onclick = async () => { const s = await edReady("테스트"); if (s) UI.startGame(s, { name: "테스터", title: "제작자" }); };
  $("#ed-export").onclick = async () => { const s = await edReady("내보내기"); if (s) LG.Workshop.downloadJSON(s); };
  $("#ed-upload").onclick = async () => { const s = await edReady("업로드"); if (s) LG.Workshop.upload(s); };
  $("#ed-load").onchange = (e) => {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => { try { LG.Editor.load(JSON.parse(r.result)); LG.Editor.changed(true); } catch (err) { LG.Platform.alert("열 수 없어요", err.message); } };
    r.readAsText(f); e.target.value = "";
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
