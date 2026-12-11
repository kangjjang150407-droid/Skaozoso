/*
 * 라이브러리 & 워크샵 (전부 무료)
 *  - 기본 시나리오: js/builtin.js
 *  - 내 라이브러리: 브라우저 localStorage (구독/직접 만든 시나리오)
 *  - 커뮤니티 워크샵: 저장소의 workshop/index.json (GitHub Pages 로 무료 호스팅)
 *  - 업로드: GitHub 에 파일 추가 PR(무료) — 자동 검증 후 병합되면 모두에게 공개
 */
(function (root) {
  const LG = (root.LG = root.LG || {});
  const KEY = "lg.library.v1";

  const Library = {
    load() {
      try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { return {}; }
    },
    save(lib) {
      localStorage.setItem(KEY, JSON.stringify(lib));
    },
    /** 플레이 가능한 전체 목록: [{ scenario, source }] */
    all() {
      const lib = Library.load();
      const out = (LG.BUILTIN_SCENARIOS || []).filter((s) => !lib[s.id]).map((s) => ({ scenario: s, source: "기본" }));
      for (const entry of Object.values(lib)) out.push(entry);
      return out;
    },
    get(id) {
      const e = Library.all().find((x) => x.scenario.id === id);
      return e && e.scenario;
    },
    put(scenario, source) {
      const lib = Library.load();
      lib[scenario.id] = { scenario, source, savedAt: Date.now() };
      Library.save(lib);
    },
    remove(id) {
      const lib = Library.load();
      delete lib[id];
      Library.save(lib);
    },
    has(id) {
      return !!Library.load()[id];
    },
  };

  function downloadJSON(scenario) {
    return LG.Platform.save(`${scenario.id}.json`, JSON.stringify(scenario, null, 2), "application/json");
  }

  /** 검증 통과 시 GitHub "새 파일" 페이지 링크를 보여줘 PR 로 업로드 (무료) */
  async function upload(scenario) {
    const { errors } = LG.Scenario.validate(scenario);
    if (errors.length) { await LG.Platform.alert("업로드 전에 고쳐 주세요", errors.join("\n")); return false; }
    const cfg = LG.config;
    const text = JSON.stringify(scenario, null, 2);
    const path = `${cfg.workshopDir}/${scenario.id}.json`;
    const short = text.length < 6000;
    const url = short
      ? `https://github.com/${cfg.repo}/new/${cfg.branch}?filename=${encodeURIComponent(path)}&value=${encodeURIComponent(text)}`
      : `https://github.com/${cfg.repo}/upload/${cfg.branch}/${cfg.workshopDir}`;
    if (!short) await downloadJSON(scenario);
    await LG.Platform.openLink("워크샵에 업로드 (무료)",
      (short
        ? "아래 버튼으로 GitHub 를 열고 'Commit changes…' → 'Propose changes' → 'Create pull request' 를 누르세요."
        : `시나리오가 커서 파일(${scenario.id}.json)로 저장했습니다. 아래 버튼으로 GitHub 업로드 페이지를 열고 그 파일을 끌어다 놓은 뒤 'Propose changes' 를 누르세요.`) +
      "\n\n자동 검사(검증 + 시뮬레이션)를 통과해 병합되면 모두의 커뮤니티 목록에 올라갑니다. GitHub 계정이 필요합니다.",
      url, "GitHub 열기 ↗");
    return true;
  }

  async function fetchCatalog() {
    const res = await fetch(LG.config.indexUrl, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  async function fetchScenario(url) {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  function install(scenario, source) {
    const { errors } = LG.Scenario.validate(scenario);
    if (errors.length) throw new Error("시나리오 오류:\n" + errors.slice(0, 8).join("\n"));
    Library.put(scenario, source);
  }

  LG.Library = Library;
  LG.Workshop = { downloadJSON, upload, fetchCatalog, fetchScenario, install };
})(window);
