/*
 * 인생 게임 보드 엔진
 * UI 와는 아래 비동기 인터페이스로만 소통합니다.
 *   ui.spin(player) -> Promise<number>
 *   ui.choose({ title, text, options:[{label, hint, disabled}] , player }) -> Promise<index>
 *   ui.combat(game, player, enemyIds) -> Promise<"win"|"lose">
 *   ui.moveTo(player, tileId) -> Promise
 *   ui.log(text, cls), ui.refresh(), ui.toast(text)
 *   ui.gameOver(results)
 */
(function (root) {
  const LG = (root.LG = root.LG || {});

  const COLORS = ["#e04848", "#3f8cff", "#f2b630", "#3fbf7f", "#b169e8", "#ff8a3d"];

  const Rules = {
    compare(a, op, b) {
      switch (op) {
        case ">": return a > b;
        case ">=": return a >= b;
        case "<": return a < b;
        case "<=": return a <= b;
        case "==": return a == b; // eslint-disable-line eqeqeq
        case "!=": return a != b; // eslint-disable-line eqeqeq
        default: return false;
      }
    },
    stat(game, p, name) {
      if (name === "turn") return game.turn;
      if (name in p.stats) return p.stats[name];
      return p[name];
    },
    check(game, p, c) {
      if (c.flag !== undefined) return !!p.flags[c.flag];
      if (c.notFlag !== undefined) return !p.flags[c.notFlag];
      if (c.career !== undefined) return p.career === c.career;
      if (c.hasSkill !== undefined) return p.skills.includes(c.hasSkill);
      if (c.ending !== undefined) return p.ending === c.ending;
      if (c.grade !== undefined) return p.grade === c.grade;
      return Rules.compare(Rules.stat(game, p, c.stat), c.op, c.value);
    },
    checkAll(game, p, list) {
      return (list || []).every((c) => Rules.check(game, p, c));
    },
    describe(c, scn) {
      const names = { money: "돈", hp: "HP", maxHp: "최대 HP", sanity: "정신력", turn: "턴", clashWins: "합 승리", kills: "처치", combatsWon: "전투 승리", combatsLost: "전투 패배", panics: "패닉", eventsSeen: "이벤트", score: "점수" };
      if (c.flag !== undefined) return `[${c.flag}]`;
      if (c.notFlag !== undefined) return `[${c.notFlag}] 없음`;
      if (c.career !== undefined) { const k = scn.careers.find((x) => x.id === c.career); return `직업: ${k ? k.name : c.career}`; }
      if (c.hasSkill !== undefined) { const k = scn.skills.find((x) => x.id === c.hasSkill); return `스킬: ${k ? k.name : c.hasSkill}`; }
      if (c.grade !== undefined) return `${c.grade}등급`;
      if (c.ending !== undefined) return `엔딩: ${c.ending}`;
      return `${names[c.stat] || c.stat} ${c.op} ${c.value}`;
    },
  };

  /** 1인용 인생 게임. (내부적으로는 players 배열에 1명) */
  class Game {
    constructor(scenario, setup, ui) {
      const playerSetups = [setup || {}];
      this.scenario = LG.Scenario.normalize(scenario);
      this.ui = ui;
      this.turn = 1;
      this.current = 0;
      this.over = false;
      const S = this.scenario;
      this.tiles = Object.fromEntries(S.board.map((t) => [t.id, t]));
      this.skills = Object.fromEntries(S.skills.map((x) => [x.id, x]));
      this.careers = Object.fromEntries(S.careers.map((x) => [x.id, x]));
      this.enemies = Object.fromEntries(S.enemies.map((x) => [x.id, x]));
      this.events = Object.fromEntries(S.events.map((x) => [x.id, x]));
      const start = S.board.find((t) => t.type === "start");
      const st = S.settings;
      this.players = playerSetups.map((ps, i) => ({
        id: i,
        name: ps.name || `플레이어 ${i + 1}`,
        title: ps.title || "",
        color: COLORS[i % COLORS.length],
        money: st.startMoney,
        hp: st.startHp,
        maxHp: st.startHp,
        sanity: st.startSanity,
        career: null,
        skills: st.startSkills.slice(),
        flags: {},
        pos: start.id,
        finished: false,
        finishOrder: 0,
        ending: null,
        stats: { clashWins: 0, kills: 0, combatsWon: 0, combatsLost: 0, panics: 0, eventsSeen: 0 },
        history: [], // 인생 카드(이미지)용 주요 사건 기록
        moneyTrack: [st.startMoney],
      }));
      this.finishCount = 0;
    }

    get cur() { return this.players[this.current]; }
    remember(p, icon, text) { p.history.push({ turn: this.turn, icon, text }); }
    money(n) { return `${n.toLocaleString()} ${this.scenario.settings.currency}`; }
    careerName(p) { return p.career ? this.careers[p.career].name : "무직"; }

    async run() {
      this.ui.refresh();
      while (!this.over) {
        const p = this.cur;
        if (!p.finished) await this.takeTurn(p);
        if (this.players.every((x) => x.finished)) break;
        this.turn++;
        this.ui.refresh();
      }
      this.finish();
    }

    async takeTurn(p) {
      this.ui.log(`— ${this.turn}턴 —`, "turn");
      this.ui.refresh();
      const n = await this.ui.spin(p);
      this.ui.log(`🎲 ${p.name}: ${n} 칸 이동`);
      await this.move(p, n);
      await this.landOn(p, this.tiles[p.pos]);
      p.moneyTrack.push(p.money);
      this.ui.refresh();
    }

    spinValue() {
      const [a, b] = this.scenario.settings.spinner;
      return a + Math.floor(Math.random() * (b - a + 1));
    }

    async move(p, steps) {
      let left = steps;
      while (left > 0) {
        const tile = this.tiles[p.pos];
        if (tile.type === "end") break;
        let nextId = tile.next[0];
        if (tile.next.length > 1) {
          const idx = await this.ui.choose({
            player: p,
            title: tile.label || "갈림길",
            text: tile.text || "어느 길로 갈까?",
            options: tile.next.map((id) => {
              const t = this.tiles[id];
              return { label: t.label || LG.Scenario.TILE_TYPES[t.type], hint: t.hint || "" };
            }),
          });
          nextId = tile.next[idx];
        }
        p.pos = nextId;
        left--;
        await this.ui.moveTo(p, nextId);
        const t = this.tiles[nextId];
        if (left > 0 && t.type === "payday") this.payday(p, t); // 지나가도 월급
        if (t.stop || t.type === "end" || t.type === "career") break; // 반드시 멈추는 칸
      }
    }

    payday(p, tile) {
      const c = p.career ? this.careers[p.career] : null;
      const pay = (c ? c.salary : 0) + (tile && tile.bonus ? tile.bonus : 0);
      p.money += pay;
      this.ui.log(`💰 월급날! ${p.name} +${this.money(pay)}`, "good");
    }

    async landOn(p, t) {
      if (t.text && t.type !== "branch" && t.type !== "event") this.ui.log(`📍 ${t.label}: ${t.text}`);
      switch (t.type) {
        case "payday": this.payday(p, t); break;
        case "money": p.money += t.value || 0; this.ui.log(`${t.label || "돈"}: ${t.value >= 0 ? "+" : ""}${this.money(t.value || 0)}`, t.value >= 0 ? "good" : "bad"); break;
        case "event": await this.runEvent(p, t.event); break;
        case "random": {
          const pool = t.pool && t.pool.length ? t.pool : Object.keys(this.events);
          if (pool.length) await this.runEvent(p, pool[Math.floor(Math.random() * pool.length)]);
          break;
        }
        case "combat": await this.combat(p, t.enemies || [t.enemy]); break;
        case "career": await this.chooseCareer(p, t.careers); break;
        case "end": this.retire(p, t); break;
        default: break;
      }
      if (t.effects) await this.apply(p, t.effects);
    }

    async chooseCareer(p, ids) {
      const list = (ids && ids.length ? ids : Object.keys(this.careers)).map((id) => this.careers[id]);
      const opts = list.map((c) => {
        const ok = Rules.checkAll(this, p, c.requires);
        const sk = c.skills.map((s) => this.skills[s].name).join(", ");
        return {
          label: `${c.name} · 월급 ${this.money(c.salary)}`,
          hint: `${c.desc || ""} 스킬: ${sk}${c.requires ? ` · 조건: ${c.requires.map((r) => Rules.describe(r, this.scenario)).join(", ")}` : ""}`,
          disabled: !ok,
        };
      });
      if (p.career) opts.push({ label: `지금 직업 유지 (${this.careerName(p)})`, hint: "" });
      const idx = await this.ui.choose({ player: p, title: "직업 선택", text: "어떤 일을 하며 살아갈까?", options: opts });
      if (idx < list.length) this.setCareer(p, list[idx].id);
    }

    setCareer(p, id) {
      const old = p.career ? this.careers[p.career] : null;
      if (old) p.skills = p.skills.filter((s) => !old.skills.includes(s) || this.scenario.settings.startSkills.includes(s));
      const c = this.careers[id];
      p.career = id;
      for (const s of c.skills) if (!p.skills.includes(s)) p.skills.push(s);
      if (c.hp) { p.maxHp = c.hp; p.hp = Math.min(p.hp, p.maxHp); }
      this.ui.log(`💼 ${p.name} 은(는) 이제 ${c.name}!`, "good");
      this.remember(p, "💼", `${c.name}(이)가 되었다`);
    }

    async runEvent(p, id) {
      const ev = this.events[id];
      if (!ev) return;
      p.stats.eventsSeen++;
      if (ev.effects) await this.apply(p, ev.effects);
      const choices = ev.choices || [];
      if (!choices.length) {
        await this.ui.choose({ player: p, title: ev.title, text: ev.text, options: [{ label: "확인" }] });
        return;
      }
      const opts = choices.map((ch) => ({
        label: ch.label,
        hint: ch.hint || (ch.requires ? `조건: ${ch.requires.map((r) => Rules.describe(r, this.scenario)).join(", ")}` : ""),
        disabled: !Rules.checkAll(this, p, ch.requires),
      }));
      const idx = await this.ui.choose({ player: p, title: ev.title, text: ev.text, options: opts });
      const ch = choices[idx];
      this.ui.log(`📜 ${ev.title} → ${ch.label}`);
      if (!ev.minor) this.remember(p, "📜", `${ev.title}: ${ch.label}`);
      if (ch.text) await this.ui.choose({ player: p, title: ev.title, text: ch.text, options: [{ label: "확인" }] });
      await this.apply(p, ch.effects || []);
    }

    async combat(p, enemyIds) {
      this.ui.log(`⚔ 전투 시작: ${enemyIds.map((id) => this.enemies[id].name).join(", ")}`, "bad");
      const result = await this.ui.combat(this, p, enemyIds);
      const cfg = this.scenario.settings.combat;
      if (result === "win") {
        p.stats.combatsWon++;
        this.remember(p, "⚔", `${enemyIds.map((id) => this.enemies[id].name).join(", ")} 격파`);
        for (const id of enemyIds) {
          const r = this.enemies[id].reward || {};
          if (r.money) { p.money += r.money; this.ui.log(`🏆 보상 +${this.money(r.money)}`, "good"); }
          if (r.effects) await this.apply(p, r.effects);
        }
        p.hp = Math.max(1, p.hp);
      } else {
        p.stats.combatsLost++;
        this.remember(p, "💀", `${enemyIds.map((id) => this.enemies[id].name).join(", ")}에게 패배`);
        const loss = Math.floor(Math.max(0, p.money) * cfg.defeatMoneyLossPercent / 100);
        p.money -= loss;
        p.hp = Math.max(1, Math.round(p.maxHp * cfg.defeatHpRestorePercent / 100));
        this.ui.log(`💀 패배… 치료비로 ${this.money(loss)} 를 잃었다.`, "bad");
      }
      return result;
    }

    async apply(p, effects) {
      for (const ef of effects) {
        const v = ef.value;
        switch (ef.type) {
          case "money": p.money += v; this.ui.log(`${v >= 0 ? "＋" : "－"} ${this.money(Math.abs(v))}`, v >= 0 ? "good" : "bad"); break;
          case "hp": p.hp = Math.max(1, Math.min(p.maxHp, p.hp + v)); this.ui.log(`HP ${v >= 0 ? "+" : ""}${v}`, v >= 0 ? "good" : "bad"); break;
          case "maxHp": p.maxHp = Math.max(1, p.maxHp + v); p.hp = Math.min(p.hp, p.maxHp); break;
          case "sanity": {
            const c = this.scenario.settings.combat;
            p.sanity = Math.max(c.sanityMin, Math.min(c.sanityMax, p.sanity + v));
            this.ui.log(`정신력 ${v >= 0 ? "+" : ""}${v}`, v >= 0 ? "good" : "bad");
            break;
          }
          case "skill_add": if (!p.skills.includes(v)) { p.skills.push(v); this.ui.log(`✨ 스킬 획득: ${this.skills[v].name}`, "good"); this.remember(p, "✨", `${this.skills[v].name} 습득`); } break;
          case "skill_remove": p.skills = p.skills.filter((s) => s !== v); break;
          case "career": this.setCareer(p, v); break;
          case "flag": p.flags[v] = true; break;
          case "unflag": delete p.flags[v]; break;
          case "combat": await this.combat(p, ef.enemies); break;
          case "move": { const before = p.pos; await this.move(p, v); if (p.pos !== before) await this.landOn(p, this.tiles[p.pos]); break; }
          case "goto": p.pos = v; await this.ui.moveTo(p, v); await this.landOn(p, this.tiles[v]); break;
          case "event": await this.runEvent(p, v); break;
          case "salary": for (let i = 0; i < (v || 1); i++) this.payday(p, null); break;
          case "log": this.ui.log(v); if (ef.remember) this.remember(p, "•", v); break;
          case "random": {
            const opts = ef.options || [];
            const total = opts.reduce((s, o) => s + (o.weight || 1), 0);
            let r = Math.random() * total;
            for (const o of opts) {
              r -= o.weight || 1;
              if (r <= 0) { if (o.text) this.ui.log(o.text); await this.apply(p, o.effects || []); break; }
            }
            break;
          }
          default: break;
        }
      }
      this.ui.refresh();
    }

    retire(p, tile) {
      if (p.finished) return;
      p.finished = true;
      p.finishOrder = ++this.finishCount;
      const bonus = Array.isArray(tile.bonus) ? tile.bonus[0] || 0 : tile.bonus || 0;
      if (bonus) p.money += bonus;
      this.remember(p, "🏁", `${this.turn}턴 만에 은퇴`);
      this.ui.log(`🏁 은퇴!${bonus ? ` 은퇴 자금 +${this.money(bonus)}` : ""}`, "good");
    }

    finish() {
      this.over = true;
      const S = this.scenario;
      const scoreOf = (p) => p.money + (p.endingObj ? p.endingObj.score || 0 : 0);
      for (const p of this.players) {
        p.endingObj = S.endings.find((e) => Rules.checkAll(this, p, e.conditions)) || { id: "none", title: "이름 없는 인생", text: "" };
        p.ending = p.endingObj.id;
        p.score = scoreOf(p);
        p.stats.score = p.score;
        p.grade = LG.Scenario.GRADES.find(([, min]) => p.score >= min)[0];
      }
      const p = this.players[0];
      p.newTitles = LG.Titles.evaluate(this, p);
      this.ui.gameOver(p);
    }
  }

  LG.Rules = Rules;
  LG.Game = Game;
})(typeof window !== "undefined" ? window : globalThis);
