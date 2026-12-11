/*
 * 화면 · 조작 (쉬운 조작)
 *  - 스페이스/엔터: 룰렛 돌리기 · 확인 · 전투 개시
 *  - 숫자 1~9: 선택지 고르기
 *  - A: 전투에서 자동 선택
 */
(function (root) {
  const LG = (root.LG = root.LG || {});
  const $ = (sel, el = document) => el.querySelector(sel);
  const h = (tag, attrs = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === "class") el.className = v;
      else if (k === "style") el.style.cssText = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) el.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return el;
  };
  LG.h = h;

  const TILE_ICON = { start: "🚩", blank: "·", event: "📜", random: "❓", combat: "⚔", payday: "💰", career: "💼", money: "🪙", branch: "🔀", end: "🏁" };
  const KIND_ICON = { attack: "⚔", guard: "🛡", evade: "💨" };
  const TYPE_NAME = { slash: "참격", pierce: "관통", blunt: "타격" };

  const UI = {
    speed: Number(localStorage.getItem("lg.speed") || 1), // 1 보통, 0.4 빠름
    keyHandler: null,

    show(id) {
      document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("active", s.id === id));
      UI.keyHandler = null;
      window.scrollTo(0, 0);
    },

    wait(ms) { return new Promise((r) => setTimeout(r, ms * UI.speed)); },

    toast(text) {
      const t = h("div", { class: "toast" }, text);
      $("#toasts").append(t);
      setTimeout(() => t.classList.add("out"), 2200);
      setTimeout(() => t.remove(), 2700);
    },

    /* ---------- 보드 ---------- */

    /** 칸 크기: 휴대폰에서는 작게 */
    cell() { return window.matchMedia("(max-width: 700px)").matches ? 66 : 92; },


    layout(scn) {
      const pos = {};
      const hasXY = scn.board.every((t) => typeof t.x === "number" && typeof t.y === "number");
      if (hasXY) { scn.board.forEach((t) => (pos[t.id] = { x: t.x, y: t.y })); return pos; }
      // 자동 배치: 출발점으로부터 거리 기준 지그재그
      const byId = Object.fromEntries(scn.board.map((t) => [t.id, t]));
      const start = scn.board.find((t) => t.type === "start") || scn.board[0];
      const depth = { [start.id]: 0 };
      const q = [start.id];
      while (q.length) {
        const id = q.shift();
        for (const n of (byId[id] && byId[id].next) || []) if (depth[n] === undefined) { depth[n] = depth[id] + 1; q.push(n); }
      }
      const lanes = {};
      const perRow = 10;
      scn.board.forEach((t) => {
        const d = depth[t.id] ?? 0;
        const lane = (lanes[d] = (lanes[d] || 0) + 1) - 1;
        const row = Math.floor(d / perRow);
        const col = row % 2 ? perRow - 1 - (d % perRow) : d % perRow;
        pos[t.id] = { x: col, y: row * 3 + lane };
      });
      return pos;
    },

    renderBoard(container, scn, players = []) {
      const CELL = UI.cell();
      container.innerHTML = "";
      const pos = UI.layout(scn);
      const xs = Object.values(pos).map((p) => p.x), ys = Object.values(pos).map((p) => p.y);
      const w = (Math.max(...xs, 0) + 1) * CELL + 20, hgt = (Math.max(...ys, 0) + 1) * CELL + 20;
      const wrap = h("div", { class: "board", style: `width:${w}px;height:${hgt}px;--tile:${CELL - 12}px` });
      const NS = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(NS, "svg");
      svg.setAttribute("width", w); svg.setAttribute("height", hgt); svg.classList.add("links");
      const ctr = (id) => ({ x: pos[id].x * CELL + 10 + CELL / 2, y: pos[id].y * CELL + 10 + CELL / 2 });
      for (const t of scn.board) for (const n of t.next) {
        if (!pos[n]) continue;
        const a = ctr(t.id), b = ctr(n);
        const line = document.createElementNS(NS, "line");
        line.setAttribute("x1", a.x); line.setAttribute("y1", a.y); line.setAttribute("x2", b.x); line.setAttribute("y2", b.y);
        svg.append(line);
      }
      wrap.append(svg);
      for (const t of scn.board) {
        const p = pos[t.id];
        const el = h("div", {
          class: `tile t-${t.type}`, "data-id": t.id,
          style: `left:${p.x * CELL + 10 + 6}px;top:${p.y * CELL + 10 + 6}px`,
          title: `${LG.Scenario.TILE_TYPES[t.type] || t.type}${t.text ? " — " + t.text : ""}`,
        }, h("div", { class: "ico" }, TILE_ICON[t.type] || "?"), h("div", { class: "lbl" }, t.label || LG.Scenario.TILE_TYPES[t.type] || ""), h("div", { class: "tokens" }));
        wrap.append(el);
      }
      container.append(wrap);
      UI.placeTokens(container, players);
    },

    placeTokens(container, players) {
      container.querySelectorAll(".tokens").forEach((t) => (t.innerHTML = ""));
      for (const p of players) {
        const tile = container.querySelector(`.tile[data-id="${CSS.escape(p.pos)}"] .tokens`);
        if (tile) tile.append(h("span", { class: "token", style: `background:${p.color}`, title: p.name }, p.name.slice(0, 1)));
      }
    },

    /* ---------- 게임 화면 ---------- */

    startGame(scenario, setup) {
      const game = new LG.Game(scenario, setup, UI.gameUI);
      UI.game = game;
      UI.show("screen-game");
      $("#game-title").textContent = game.scenario.title;
      $("#log").innerHTML = "";
      UI.renderBoard($("#board"), game.scenario, game.players);
      game.run().catch((e) => { console.error(e); UI.toast("오류: " + e.message); });
    },

    refreshPlayers() {
      const g = UI.game;
      if (!g) return;
      const box = $("#players");
      box.innerHTML = "";
      for (const p of g.players) {
        const sp = p.sanity;
        box.append(h("div", { class: "pcard", style: `--pc:${p.color}` },
          h("div", { class: "pname" }, p.title ? h("span", { class: "ptitle" }, `「${p.title}」`) : null, p.name, p.finished ? " 🏁" : ""),
          h("div", { class: "pline" }, `💼 ${g.careerName(p)}`),
          h("div", { class: "pline money" }, `🪙 ${g.money(p.money)}`),
          bar("HP", p.hp, p.maxHp, "hp"),
          h("div", { class: "pline" }, `🧠 정신력 ${sp > 0 ? "+" : ""}${sp}`, h("span", { class: "muted" }, ` (앞면 ${50 + sp}%)`)),
          h("div", { class: "pline muted" }, `🎯 스킬: ${p.skills.map((id) => g.skills[id] ? g.skills[id].name : id).join(", ") || "없음"}`),
          h("div", { class: "pline muted" }, `⏳ ${g.turn}턴 · ⚔ ${p.stats.combatsWon}승 ${p.stats.combatsLost}패`),
        ));
      }
      UI.placeTokens($("#board"), g.players);
    },

    log(text, cls = "") {
      const el = h("div", { class: `logline ${cls}` }, text);
      const box = $("#log");
      box.append(el);
      box.scrollTop = box.scrollHeight;
    },

    /* ---------- 공통 선택 모달 ---------- */

    choose({ title, text, options, player }) {
      return new Promise((resolve) => {
        const modal = $("#modal");
        const body = h("div", { class: "modal-box" },
          h("h2", {}, title || ""),
          text ? h("p", { class: "modal-text" }, text) : null,
          h("div", { class: "options" }, options.map((o, i) =>
            h("button", { class: "opt", disabled: o.disabled, onclick: () => done(i) },
              h("span", { class: "key" }, i + 1), h("span", { class: "olabel" }, o.label), o.hint ? h("span", { class: "ohint" }, o.hint) : null))),
          h("div", { class: "keyhint" }, options.length > 1 ? "숫자 키로 선택 · 스페이스 = 첫 번째 가능한 선택" : "스페이스 / 엔터로 확인"),
        );
        modal.innerHTML = "";
        modal.append(body);
        modal.classList.add("open");
        const prev = UI.keyHandler;
        const done = (i) => {
          if (options[i].disabled) return;
          modal.classList.remove("open");
          UI.keyHandler = prev;
          resolve(i);
        };
        UI.keyHandler = (e) => {
          const n = Number(e.key);
          if (n >= 1 && n <= options.length) done(n - 1);
          else if (e.key === " " || e.key === "Enter") { const i = options.findIndex((o) => !o.disabled); if (i >= 0) done(i); }
          else return false;
          return true;
        };
      });
    },

    /* ---------- 룰렛 ---------- */

    spin(player) {
      return new Promise((resolve) => {
        const btn = $("#spin-btn");
        const wheel = $("#wheel");
        $("#turn-info").innerHTML = "";
        $("#turn-info").append(h("b", { style: `color:${player.color}` }, `${UI.game.turn}턴`), " — 룰렛을 돌리세요");
        btn.disabled = false;
        btn.focus({ preventScroll: true });
        const go = async () => {
          btn.disabled = true;
          UI.keyHandler = null;
          const n = UI.game.spinValue();
          const [a, b] = UI.game.scenario.settings.spinner;
          for (let i = 0; i < 12; i++) { wheel.textContent = a + Math.floor(Math.random() * (b - a + 1)); await UI.wait(45 + i * 8); }
          wheel.textContent = n;
          wheel.classList.add("pop"); setTimeout(() => wheel.classList.remove("pop"), 300);
          await UI.wait(250);
          resolve(n);
        };
        btn.onclick = go;
        UI.keyHandler = (e) => { if (e.key === " " || e.key === "Enter") { go(); return true; } return false; };
      });
    },

    async moveTo(player) {
      UI.placeTokens($("#board"), UI.game.players);
      const el = $(`#board .tile[data-id="${CSS.escape(player.pos)}"]`);
      if (el) {
        el.classList.add("flash"); setTimeout(() => el.classList.remove("flash"), 300);
        el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
      }
      await UI.wait(220);
    },

    /* ---------- 전투 ---------- */

    combat(game, player, enemyIds) {
      return new Promise((resolve) => {
        const cfg = game.scenario.settings.combat;
        const pDef = { name: player.name, hp: player.hp, maxHp: player.maxHp, sanity: player.sanity, stats: player.stats,
          speed: player.career ? game.careers[player.career].speed : [2, 6],
          dice: player.career ? game.careers[player.career].dice : 1,
          skills: player.skills.length ? player.skills : ["__punch"] };
        const skills = Object.assign({ __punch: { id: "__punch", name: "주먹", kind: "attack", type: "blunt", base: 2, coins: 1, coinPower: 2 } }, game.skills);
        const state = LG.Combat.createState([pDef], enemyIds.map((id) => Object.assign({}, game.enemies[id])), cfg);
        const ov = $("#combat");
        ov.classList.add("open");
        let busy = false;

        const finish = (result) => {
          const u = state.players[0];
          player.hp = u.hp; player.sanity = u.sanity;
          ov.classList.remove("open");
          UI.keyHandler = null;
          resolve(result);
        };

        const newRound = () => {
          LG.Combat.startRound(state);
          LG.Combat.planEnemies(state, skills);
          for (const d of state.players[0].dice) {
            d.skill = skills[d.options[0]];
            d.target = state.enemies.find(LG.Combat.alive);
          }
          active = 0;
          render();
        };

        let active = 0;
        const autoPick = () => {
          for (const d of state.players[0].dice) {
            // 상대 의도에 맞춰 승률/기대 위력이 가장 높은 스킬 선택
            let best = null, bestScore = -1;
            for (const id of d.options) {
              const sk = skills[id];
              const foe = state.enemies.filter(LG.Combat.alive).map((e) => e.dice.find((ed) => ed.target === d)).find(Boolean);
              const score = foe && sk.kind === "attack" && foe.skill.kind === "attack" ? clashOdds(state.players[0], sk, foe.owner, foe.skill) : expected(state.players[0], sk) / 20;
              if (score > bestScore) { bestScore = score; best = sk; }
            }
            d.skill = best;
            const weakest = state.enemies.filter(LG.Combat.alive).sort((a, b) => a.hp - b.hp)[0];
            d.target = weakest;
          }
          render();
        };

        const execute = async () => {
          if (busy) return;
          busy = true;
          render();
          const log = LG.Combat.resolveRound(state);
          const box = $("#combat-log");
          for (const l of log) {
            box.append(h("div", { class: `clog ${l.kind}` }, l.text));
            box.scrollTop = box.scrollHeight;
            if (l.kind === "hit" || l.kind === "clash-roll") renderUnits();
            await UI.wait(l.kind === "clash-start" ? 420 : 260);
          }
          renderUnits();
          busy = false;
          const out = LG.Combat.outcome(state);
          if (out) {
            await UI.wait(400);
            await UI.choose({ title: out === "win" ? "승리!" : "패배…", text: out === "win" ? "적을 모두 쓰러뜨렸다." : "의식이 멀어진다…", options: [{ label: "확인" }] });
            finish(out);
          } else if (state.round >= 30) {
            finish("lose");
          } else newRound();
        };

        const unitCard = (u, isEnemy) => {
          const targeted = isEnemy && state.players[0].dice[active] && state.players[0].dice[active].target === u;
          return h("div", { class: `ucard ${isEnemy ? "enemy" : "ally"} ${LG.Combat.alive(u) ? "" : "dead"} ${targeted ? "targeted" : ""}`,
            onclick: () => { if (isEnemy && LG.Combat.alive(u) && !busy) { state.players[0].dice[active].target = u; render(); } } },
            h("div", { class: "uname" }, u.name, u.panic ? " 😵패닉" : ""),
            bar("HP", u.hp, u.maxHp, "hp"),
            h("div", { class: "usp" }, `🧠 ${u.sanity > 0 ? "+" : ""}${u.sanity} (앞면 ${Math.round(LG.Combat.headsChance(u) * 100)}%)`),
            h("div", { class: "udice" }, u.dice.map((d) => h("span", { class: "die" }, `⚡${d.speed}`))),
            isEnemy ? h("div", { class: "intent" }, u.dice.map((d) => d.skill ? `${KIND_ICON[d.skill.kind]} ${d.skill.name} ${power(d.skill)} → ${state.players[0].name}${state.players[0].dice.length > 1 ? ` 주사위${d.target ? d.target.index + 1 : ""}` : ""}` : "").join(" / ")) : null,
          );
        };

        const renderUnits = () => {
          const ue = $("#combat-enemies"), ua = $("#combat-allies");
          ue.innerHTML = ""; ua.innerHTML = "";
          state.enemies.forEach((e) => ue.append(unitCard(e, true)));
          state.players.forEach((p) => ua.append(unitCard(p, false)));
        };

        const render = () => {
          $("#combat-round").textContent = `${state.round} 턴`;
          renderUnits();
          const me = state.players[0];
          const panel = $("#combat-skills");
          panel.innerHTML = "";
          if (me.panic) panel.append(h("div", { class: "panic-msg" }, "😵 패닉! 이번 턴은 행동할 수 없습니다."));
          const pairs = LG.Combat.pairDice(state);
          const incoming = state.enemies.filter(LG.Combat.alive).flatMap((e) => e.dice).filter((ed) => !ed.owner.panic && ed.skill && ed.skill.kind === "attack" && !pairs.some(([, x]) => x === ed));
          if (!me.panic) me.dice.forEach((d, di) => {
            const pair = pairs.find(([a]) => a === d);
            const vs = pair ? pair[1] : null;
            panel.append(h("div", { class: `dierow ${di === active ? "active" : ""}`, onclick: () => { active = di; render(); } },
              h("div", { class: "dieinfo" }, h("b", {}, `주사위 ${di + 1}`), ` ⚡속도 ${d.speed}`, h("span", { class: "dsep" }, " · "), `대상: ${d.target ? d.target.name : "-"}`,
                vs ? h("div", { class: "clashinfo" }, `합 상대: ${vs.skill.name}${d.skill && d.skill.kind === "attack" && vs.skill.kind === "attack" ? ` · 승률 ${Math.round(clashOdds(me, d.skill, vs.owner, vs.skill) * 100)}%` : ""}`) : h("div", { class: "clashinfo muted" }, "일방 공격")),
              h("div", { class: "skillopts" }, d.options.map((id) => {
                const sk = skills[id];
                return h("button", { class: `skill k-${sk.kind} ${d.skill === sk ? "sel" : ""}`, disabled: busy, title: sk.desc || "",
                  onclick: (e) => { e.stopPropagation(); d.skill = sk; active = di; render(); } },
                  h("div", { class: "sname" }, `${KIND_ICON[sk.kind]} ${sk.name}`),
                  h("div", { class: "spow" }, power(sk)),
                  h("div", { class: "coins" }, "●".repeat(sk.coins)),
                  h("div", { class: "stype" }, `${TYPE_NAME[sk.type]} · 기대 ${expected(me, sk).toFixed(1)}`));
              })),
            ));
          });
          if (incoming.length && !me.panic) panel.append(h("div", { class: "warnline" }, `⚠ 그대로 맞게 될 적 공격 ${incoming.length}개: ${incoming.map((ed) => ed.skill.name).join(", ")} (속도를 이용해 끌어오면 합으로 막을 수 있어요)`));
          $("#combat-go").disabled = busy;
          $("#combat-auto").disabled = busy;
        };

        $("#combat-log").innerHTML = "";
        $("#combat-go").onclick = execute;
        $("#combat-auto").onclick = autoPick;
        UI.keyHandler = (e) => {
          if (busy) return false;
          if (e.key === " " || e.key === "Enter") { execute(); return true; }
          if (e.key === "a" || e.key === "A" || e.key === "ㅁ") { autoPick(); return true; }
          const n = Number(e.key);
          const d = state.players[0].dice[active];
          if (d && n >= 1 && n <= d.options.length) { d.skill = skills[d.options[n - 1]]; render(); return true; }
          if (e.key === "Tab") { active = (active + 1) % state.players[0].dice.length; render(); return true; }
          return false;
        };
        newRound();
      });
    },

    /* ---------- 결과 ---------- */

    gameOver(p) {
      const g = UI.game;
      const allNew = LG.Titles.unlock(p.newTitles);
      UI.show("screen-result");
      const box = $("#result-list");
      box.innerHTML = "";
      {
        const preview = LG.LifeCard.draw(g, p);
        preview.className = "card-preview";
        box.append(h("div", { class: "result", style: `--pc:${p.color}` },
          h("div", { class: `rrank g-${p.grade}` }, p.grade, h("small", {}, "등급")),
          h("div", { class: "rbody" },
            h("div", { class: "rname" }, p.title ? h("span", { class: "ptitle" }, `「${p.title}」`) : null, p.name),
            h("div", {}, `${g.careerName(p)} · ${g.money(p.money)} · 점수 ${p.score.toLocaleString()}`),
            h("div", { class: "rend" }, `엔딩: ${p.endingObj.title}`),
            p.endingObj.text ? h("p", { class: "muted" }, p.endingObj.text) : null,
            h("div", { class: "rtitles" }, p.newTitles.map((t) => h("span", { class: `badge r-${t.rarity || "common"} ${allNew.includes(t) ? "new" : ""}`, title: t.desc }, allNew.includes(t) ? `NEW ${t.name}` : t.name))),
            h("h4", {}, "인생 타임라인"),
            h("ol", { class: "timeline" }, p.history.map((e) => h("li", {}, h("span", { class: "muted" }, `T${e.turn} `), `${e.icon} ${e.text}`))),
            h("button", { class: "btn", onclick: () => LG.LifeCard.download(g, p) }, "🖼 인생 카드 이미지로 저장"),
          ),
          preview,
        ));
      }
      if (allNew.length) UI.toast(`새 칭호 ${allNew.length}개 획득! 칭호 화면에서 장착하세요.`);
    },
  };

  /* ---------- 도우미 ---------- */

  function bar(label, v, max, cls) {
    const pct = Math.max(0, Math.min(100, (v / max) * 100));
    return h("div", { class: `bar ${cls}` }, h("div", { class: "fill", style: `width:${pct}%` }), h("span", {}, `${label} ${v}/${max}`));
  }
  function power(sk) {
    return `${sk.base} ${sk.coinPower >= 0 ? "+" : ""}${sk.coinPower}×${sk.coins}`;
  }
  function expected(u, sk) {
    return sk.base + sk.coins * sk.coinPower * LG.Combat.headsChance(u);
  }
  function clashOdds(a, sa, b, sb, n = 300) {
    let win = 0;
    for (let i = 0; i < n; i++) {
      let ca = sa.coins, cb = sb.coins, k = 0;
      while (ca > 0 && cb > 0 && k++ < 50) {
        const pa = LG.Combat.rollPower(a, sa, ca).power, pb = LG.Combat.rollPower(b, sb, cb).power;
        if (pa > pb) cb--; else if (pb > pa) ca--;
      }
      if (ca > 0) win++;
    }
    return win / n;
  }

  UI.gameUI = {
    spin: (p) => UI.spin(p),
    choose: (o) => UI.choose(o),
    combat: (g, p, e) => UI.combat(g, p, e),
    moveTo: (p, id) => UI.moveTo(p, id),
    log: (t, c) => UI.log(t, c),
    refresh: () => UI.refreshPlayers(),
    toast: (t) => UI.toast(t),
    gameOver: (r) => UI.gameOver(r),
  };

  document.addEventListener("keydown", (e) => {
    if (!UI.keyHandler) return;
    const tag = (e.target.tagName || "").toLowerCase();
    if (tag === "textarea" || tag === "input" || tag === "select") return;
    if (UI.keyHandler(e)) e.preventDefault();
  });

  LG.UI = UI;
})(window);
