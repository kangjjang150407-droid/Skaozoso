/*
 * 코인 합(合) 전투 엔진 — 림버스 컴퍼니식 전투에서 영감을 받은 시스템
 *
 *  - 스킬 = 기본 위력(base) + 코인 n개(coins) × 코인 위력(coinPower)
 *  - 코인 앞면 확률 = 50% + 정신력(SP)%   (SP -45 ~ +45)
 *  - 서로를 노린 공격 스킬끼리는 "합"을 겨룸: 진 쪽은 코인 1개 파괴, 한쪽 코인이 0이 될 때까지 반복
 *  - 합에서 이긴 쪽은 남은 코인으로 공격 (코인마다 위력이 누적되며 매 코인 피해)
 *  - 속도: 매 턴 속도 주사위를 굴림. 더 빠른 주사위는 상대를 "끌어와" 합을 강제할 수 있음
 *  - 수비(guard): 위력만큼 피해 흡수 / 회피(evade): 들어오는 코인과 위력 비교해 이기면 무효
 *  - SP 가 최저치에 닿으면 "패닉": 그 턴 행동 불가
 *
 * 순수 로직만 담고 있어 UI 없이 테스트할 수 있습니다. (Node 지원)
 */
(function (root) {
  const LG = (root.LG = root.LG || {});

  const Combat = {
    rng: Math.random,

    randInt(min, max) {
      return min + Math.floor(Combat.rng() * (max - min + 1));
    },

    headsChance(unit) {
      return Math.min(0.95, Math.max(0.05, 0.5 + unit.sanity / 100));
    },

    flip(unit) {
      return Combat.rng() < Combat.headsChance(unit);
    },

    /** 코인 n개를 한 번에 던진 위력 (합/수비용) */
    rollPower(unit, skill, coins) {
      let heads = 0;
      for (let i = 0; i < coins; i++) if (Combat.flip(unit)) heads++;
      return { power: skill.base + heads * skill.coinPower, heads };
    },

    /**
     * 유닛 생성
     * def: { name, hp, maxHp, sanity, speed:[min,max], dice, skills:[id], resist }
     */
    createUnit(def, side, cfg) {
      return {
        uid: side + "-" + Math.random().toString(36).slice(2, 8),
        side, // "player" | "enemy"
        name: def.name,
        hp: def.hp,
        maxHp: def.maxHp || def.hp,
        sanity: def.sanity || 0,
        speedRange: def.speed || [2, 6],
        diceCount: Math.max(1, def.dice || 1),
        skills: def.skills.slice(),
        resist: def.resist || {},
        panic: false,
        dice: [],
        ref: def.ref,
        stats: def.stats || null, // 플레이어 칭호 집계용 (clashWins, kills, panics)
        cfg,
      };
    },

    alive(u) {
      return u.hp > 0;
    },

    addSanity(u, amount) {
      const c = u.cfg;
      u.sanity = Math.max(c.sanityMin, Math.min(c.sanityMax, u.sanity + amount));
    },

    /** 턴 시작: 속도 주사위 굴림, 패닉 판정, 선택지 생성 */
    startRound(state) {
      const all = state.players.concat(state.enemies).filter(Combat.alive);
      for (const u of all) {
        u.panic = u.sanity <= u.cfg.sanityMin;
        if (u.panic && u.stats) u.stats.panics = (u.stats.panics || 0) + 1;
        u.dice = [];
        for (let i = 0; i < u.diceCount; i++) {
          const die = { owner: u, index: i, speed: Combat.randInt(u.speedRange[0], u.speedRange[1]), skill: null, target: null, used: false };
          // 림버스처럼 매 턴 스킬 중 일부만 선택지로 제시
          const n = Math.min(u.cfg.choicesPerDie, Math.max(1, u.skills.length));
          const pool = u.skills.slice();
          die.options = [];
          for (let k = 0; k < n && pool.length; k++) die.options.push(pool.splice(Math.floor(Combat.rng() * pool.length), 1)[0]);
          u.dice.push(die);
        }
      }
      state.round = (state.round || 0) + 1;
    },

    /** 적 AI: 무작위 스킬, 무작위 플레이어 주사위를 목표로 */
    planEnemies(state, skillsById) {
      const targets = state.players.filter(Combat.alive).flatMap((p) => p.dice);
      for (const e of state.enemies.filter(Combat.alive)) {
        for (const d of e.dice) {
          d.skill = skillsById[d.options[Math.floor(Combat.rng() * d.options.length)]];
          d.target = targets.length ? targets[Math.floor(Combat.rng() * targets.length)] : null;
        }
      }
    },

    /**
     * 턴 실행. 플레이어 주사위는 미리 skill(객체)과 target(적 유닛)을 설정해 두어야 함.
     * 반환: 로그 배열 [{ kind, text, ... }]
     */
    resolveRound(state) {
      const log = [];
      const say = (text, kind = "info", extra = {}) => log.push(Object.assign({ kind, text }, extra));
      const pDice = state.players.filter(Combat.alive).flatMap((u) => u.dice);
      const eDice = state.enemies.filter(Combat.alive).flatMap((u) => u.dice);

      for (const u of state.players.concat(state.enemies)) if (u.panic && Combat.alive(u)) say(`${u.name} 은(는) 패닉 상태라 행동할 수 없다!`, "panic");

      // 1) 합 결정
      const pairs = Combat.pairDice(state).map(([a, b]) => {
        a.used = b.used = true;
        return { a, b, speed: Math.max(a.speed, b.speed) };
      });
      // 2) 일방 행동
      const singles = pDice.concat(eDice)
        .filter((d) => !d.used && !d.owner.panic && d.skill)
        .map((d) => ({ a: d, speed: d.speed }));

      const actions = pairs.concat(singles).sort((x, y) => y.speed - x.speed);

      for (const act of actions) {
        if (state.players.every((u) => !Combat.alive(u)) || state.enemies.every((u) => !Combat.alive(u))) break;
        if (act.b) Combat.clash(act.a, act.b, say);
        else Combat.oneSided(act.a, say);
      }
      // 패닉은 한 턴 지속 후 SP 0 으로 회복
      for (const u of state.players.concat(state.enemies)) if (u.panic) { u.panic = false; u.sanity = 0; }
      return log;
    },

    /** 합 짝 짓기: 서로 노린 주사위 → 합, 아니면 더 빠른 플레이어 주사위가 적 주사위를 끌어옴 */
    pairDice(state) {
      const taken = new Set();
      const pairs = [];
      for (const pd of state.players.filter(Combat.alive).flatMap((u) => u.dice)) {
        if (pd.owner.panic || !pd.skill || !pd.target || !Combat.alive(pd.target)) continue;
        const candidates = pd.target.dice.filter((ed) => !taken.has(ed) && !ed.owner.panic && ed.skill);
        const partner = candidates.find((ed) => ed.target === pd) || candidates.find((ed) => pd.speed > ed.speed);
        if (partner) { taken.add(partner); pairs.push([pd, partner]); }
      }
      return pairs;
    },

    targetUnitOf(die) {
      if (!die.target) return null;
      return die.target.owner ? die.target.owner : die.target; // 적은 플레이어 주사위를, 플레이어는 적 유닛을 노림
    },

    clash(da, db, say) {
      const A = da.owner, B = db.owner;
      if (!Combat.alive(A) || !Combat.alive(B)) return;
      const sa = da.skill, sb = db.skill;
      say(`⚔ 합! ${A.name}「${sa.name}」(속도 ${da.speed}) vs ${B.name}「${sb.name}」(속도 ${db.speed})`, "clash-start");

      // 공격 vs 방어 → 합 없이 방어 스킬로 받아냄
      if (sa.kind !== "attack" || sb.kind !== "attack") {
        if (sa.kind === "attack") return Combat.strike(A, sa, sa.coins, B, sb, say);
        if (sb.kind === "attack") return Combat.strike(B, sb, sb.coins, A, sa, say);
        say("서로 방어 자세를 취했다. 아무 일도 일어나지 않았다.");
        return;
      }

      let ca = sa.coins, cb = sb.coins, count = 0;
      while (ca > 0 && cb > 0 && count < 50) {
        count++;
        const ra = Combat.rollPower(A, sa, ca), rb = Combat.rollPower(B, sb, cb);
        const line = `  ${count}합: ${ra.power} (앞면 ${ra.heads}/${ca}) vs ${rb.power} (앞면 ${rb.heads}/${cb})`;
        let res;
        if (ra.power > rb.power) { cb--; res = `${A.name} 승`; }
        else if (rb.power > ra.power) { ca--; res = `${B.name} 승`; }
        else res = "무승부";
        say(`${line} → ${res}`, "clash-roll", { a: ra.power, b: rb.power });
      }
      const winner = ca > 0 ? A : B;
      if (winner.stats) winner.stats.clashWins = (winner.stats.clashWins || 0) + 1;
      const [W, L, ws, coinsLeft] = ca > 0 ? [A, B, sa, ca] : [B, A, sb, cb];
      Combat.addSanity(W, W.cfg.clashWinSanity);
      Combat.addSanity(L, L.cfg.clashLoseSanity);
      say(`${W.name} 합 승리! (SP ${fmt(W.cfg.clashWinSanity)}) / ${L.name} (SP ${fmt(L.cfg.clashLoseSanity)})`, "clash-win", { winner: W.side });
      Combat.strike(W, ws, coinsLeft, L, null, say);
    },

    oneSided(d, say) {
      const A = d.owner;
      const T = Combat.targetUnitOf(d);
      if (!Combat.alive(A)) return;
      if (d.skill.kind !== "attack") { say(`${A.name}「${d.skill.name}」— 방어 자세 (공격받지 않음)`); return; }
      let target = T;
      if (!target || !Combat.alive(target)) {
        const foes = A.foes().filter(Combat.alive);
        if (!foes.length) return;
        target = foes[0];
      }
      say(`➤ ${A.name}「${d.skill.name}」일방 공격 → ${target.name} (속도 ${d.speed})`, "one-sided");
      Combat.strike(A, d.skill, d.skill.coins, target, null, say);
    },

    /** 남은 코인으로 공격. defSkill 이 있으면 수비/회피 적용 */
    strike(A, skill, coins, T, defSkill, say) {
      let power = skill.base;
      let shield = 0;
      let evadeAlive = false;
      if (defSkill && defSkill.kind === "guard") {
        shield = Combat.rollPower(T, defSkill, defSkill.coins).power;
        say(`  🛡 ${T.name}「${defSkill.name}」보호막 ${shield}`, "guard");
      }
      if (defSkill && defSkill.kind === "evade") evadeAlive = true;
      const mult = T.resist[skill.type] ?? 1;

      for (let i = 0; i < coins; i++) {
        if (!Combat.alive(T)) break;
        const heads = Combat.flip(A);
        if (heads) power += skill.coinPower;
        if (evadeAlive) {
          const ev = Combat.rollPower(T, defSkill, defSkill.coins).power;
          if (ev > power) {
            say(`  💨 코인${i + 1} (${power}) — ${T.name} 회피 성공 (${ev})`, "evade");
            continue;
          }
          evadeAlive = false;
          say(`  💥 ${T.name} 회피 실패 (${ev})`, "evade");
        }
        let dmg = Math.max(0, Math.round(power * mult));
        if (shield > 0) {
          const ab = Math.min(shield, dmg);
          shield -= ab;
          dmg -= ab;
        }
        T.hp = Math.max(0, T.hp - dmg);
        say(`  코인${i + 1} ${heads ? "앞면" : "뒷면"} → 위력 ${power}${mult !== 1 ? ` ×${mult}` : ""} · ${T.name} 피해 ${dmg} (HP ${T.hp}/${T.maxHp})`, "hit", { target: T.uid, dmg });
      }
      if (!Combat.alive(T)) {
        if (A.stats) A.stats.kills = (A.stats.kills || 0) + 1;
        Combat.addSanity(A, A.cfg.killSanity);
        say(`☠ ${T.name} 쓰러짐! (${A.name} SP ${fmt(A.cfg.killSanity)})`, "kill");
      }
    },

    /** 전투 상태 생성 */
    createState(playerDefs, enemyDefs, cfg) {
      const state = {
        round: 0,
        players: playerDefs.map((d) => Combat.createUnit(d, "player", cfg)),
        enemies: enemyDefs.map((d) => Combat.createUnit(d, "enemy", cfg)),
      };
      for (const p of state.players) p.foes = () => state.enemies;
      for (const e of state.enemies) e.foes = () => state.players;
      return state;
    },

    outcome(state) {
      if (state.enemies.every((u) => !Combat.alive(u))) return "win";
      if (state.players.every((u) => !Combat.alive(u))) return "lose";
      return null;
    },

    /** 자동 진행 (테스트·시뮬레이션용): 플레이어도 무작위로 행동 */
    autoPlay(state, skillsById, maxRounds = 30) {
      const log = [];
      while (!Combat.outcome(state) && state.round < maxRounds) {
        Combat.startRound(state);
        Combat.planEnemies(state, skillsById);
        for (const p of state.players.filter(Combat.alive))
          for (const d of p.dice) {
            d.skill = skillsById[d.options.find((id) => skillsById[id].kind === "attack") || d.options[0]];
            d.target = state.enemies.filter(Combat.alive)[0];
          }
        log.push(...Combat.resolveRound(state));
      }
      return { result: Combat.outcome(state) || "timeout", log };
    },
  };

  function fmt(n) {
    return (n >= 0 ? "+" : "") + n;
  }

  LG.Combat = Combat;
  if (typeof module !== "undefined" && module.exports) module.exports = Combat;
})(typeof window !== "undefined" ? window : globalThis);
