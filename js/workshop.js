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
    const blob = new Blob([JSON.stringify(scenario, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${scenario.id}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  /** 검증 통과 시 GitHub "새 파일" 페이지를 열어 PR 로 업로드 (무료) */
  function upload(scenario) {
    const { errors } = LG.Scenario.validate(scenario);
    if (errors.length) { alert("업로드 전에 오류를 고쳐 주세요:\n\n" + errors.join("\n")); return false; }
    const cfg = LG.config;
    const text = JSON.stringify(scenario, null, 2);
    const path = `${cfg.workshopDir}/${scenario.id}.json`;
    const base = `https://github.com/${cfg.repo}/new/${cfg.branch}`;
    downloadJSON(scenario);
    if (text.length < 6000) {
      window.open(`${base}?filename=${encodeURIComponent(path)}&value=${encodeURIComponent(text)}`, "_blank");
    } else {
      // URL 길이 제한 → 업로드 페이지에서 방금 받은 파일을 끌어다 놓기
      window.open(`https://github.com/${cfg.repo}/upload/${cfg.branch}/${cfg.workshopDir}`, "_blank");
    }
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
