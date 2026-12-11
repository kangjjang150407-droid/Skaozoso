/*
 * 플랫폼 어댑터 — 일반 브라우저(GitHub Pages 등)와 Claude 아티팩트 뷰어 양쪽에서 동작하게 함
 *  - 파일 저장: 뷰어에서는 downloads 기능, 일반 브라우저에서는 <a download>
 *  - 확인/알림 창: 브라우저 기본 confirm/alert 대신 게임 안 모달 사용 (뷰어에서 막혀 있음)
 *  - 외부 링크: window.open 대신 모달 안의 일반 링크
 */
(function (root) {
  const LG = (root.LG = root.LG || {});
  let downloadsPromise = null;

  function getDownloads() {
    if (!root.claude || typeof root.claude.use !== "function") return Promise.resolve(null);
    if (!downloadsPromise) downloadsPromise = root.claude.use("downloads").catch(() => null);
    return downloadsPromise;
  }
  getDownloads();

  function anchorSave(filename, blob) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  const Platform = {
    inViewer: !!(root.claude && root.claude.use) || root.self !== root.top,

    /** 파일 저장. data: string | Blob */
    async save(filename, data, mime = "application/octet-stream") {
      const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
      const dl = await getDownloads();
      if (dl) {
        try { await dl.save({ filename, data: blob }); LG.UI && LG.UI.toast("저장했습니다"); }
        catch (e) {
          if (e && e.code === "declined") return;
          LG.UI && LG.UI.toast("이 화면에서는 파일을 저장할 수 없습니다");
        }
        return;
      }
      if (Platform.inViewer && !(root.claude && root.claude.use)) {
        LG.UI && LG.UI.toast("이 화면에서는 파일을 저장할 수 없습니다");
        return;
      }
      anchorSave(filename, blob);
    },

    async confirm(title, text) {
      const i = await LG.UI.choose({ title, text, options: [{ label: "예" }, { label: "아니요" }] });
      return i === 0;
    },

    async alert(title, text) {
      await LG.UI.choose({ title, text, options: [{ label: "확인" }] });
    },

    /** 외부 링크를 모달 안의 일반 <a> 로 보여줌 (팝업 차단 · 뷰어 제한 회피) */
    async openLink(title, text, url, label) {
      const modal = document.getElementById("modal");
      return new Promise((resolve) => {
        const close = () => { modal.classList.remove("open"); LG.UI.keyHandler = prev; resolve(); };
        const box = LG.h("div", { class: "modal-box" },
          LG.h("h2", {}, title),
          LG.h("p", { class: "modal-text" }, text),
          LG.h("div", { class: "options" },
            LG.h("a", { class: "opt btn primary", href: url, target: "_blank", rel: "noopener", onclick: () => setTimeout(close, 100) }, label),
            LG.h("button", { class: "opt", onclick: close }, "닫기")));
        modal.innerHTML = "";
        modal.append(box);
        modal.classList.add("open");
        const prev = LG.UI.keyHandler;
        LG.UI.keyHandler = (e) => { if (e.key === "Escape") { close(); return true; } return false; };
      });
    },
  };

  LG.Platform = Platform;
})(window);
