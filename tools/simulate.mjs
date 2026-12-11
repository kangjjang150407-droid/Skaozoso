// 사용법: node tools/simulate.mjs [시나리오 경로] [판 수]
// UI 없이 무작위로 끝까지 플레이해 시나리오가 막히지 않는지, 밸런스가 어떤지 확인합니다.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
for (const f of ["scenario", "combat", "engine", "titles"]) require(path.join(root, `js/${f}.js`));
const LG = globalThis.LG;

const file = process.argv[2] || path.join(root, "workshop/scenarios/gray-city-life.json");
const games = Number(process.argv[3] || 200);
const scn = JSON.parse(fs.readFileSync(file, "utf8"));

const stats = { grades: {}, endings: {}, titles: {}, wins: 0, losses: 0, turns: 0, money: 0 };
for (let g = 0; g < games; g++) {
  let done = false;
  const ui = {
    spin: async () => game.spinValue(),
    choose: async ({ options }) => {
      const ok = options.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0);
      return ok[Math.floor(Math.random() * ok.length)];
    },
    combat: async (game, p, enemyIds) => {
      const st = game.scenario.settings.combat;
      const s = LG.Combat.createState([{ name: p.name, hp: p.hp, maxHp: p.maxHp, sanity: p.sanity, stats: p.stats,
        speed: p.career ? game.careers[p.career].speed : [2, 6], dice: p.career ? game.careers[p.career].dice : 1,
        skills: p.skills.length ? p.skills : ["__punch"] }], enemyIds.map((id) => ({ ...game.enemies[id] })), st);
      const skills = { __punch: { id: "__punch", name: "주먹", kind: "attack", type: "blunt", base: 2, coins: 1, coinPower: 2 }, ...game.skills };
      const r = LG.Combat.autoPlay(s, skills);
      p.hp = s.players[0].hp; p.sanity = s.players[0].sanity;
      r.result === "win" ? stats.wins++ : stats.losses++;
      return r.result === "win" ? "win" : "lose";
    },
    moveTo: async () => {}, log: () => {}, refresh: () => {}, toast: () => {},
    gameOver: (p) => {
      done = true;
      {
        stats.grades[p.grade] = (stats.grades[p.grade] || 0) + 1;
        stats.endings[p.endingObj.title] = (stats.endings[p.endingObj.title] || 0) + 1;
        for (const t of p.newTitles) stats.titles[t.name] = (stats.titles[t.name] || 0) + 1;
        stats.money += p.money;
      }
    },
  };
  const game = new LG.Game(scn, { name: "A" }, ui);
  await game.run();
  if (!done) throw new Error("게임이 끝나지 않음");
  stats.turns += game.turn;
}
const n = games;
console.log(`${games}판 (1인) 시뮬레이션 완료`);
console.log(`평균 턴 ${(stats.turns / games).toFixed(1)} · 평균 최종 재산 ${Math.round(stats.money / n)} · 전투 승률 ${Math.round(stats.wins / (stats.wins + stats.losses) * 100)}%`);
console.log("등급:", stats.grades);
console.log("엔딩:", stats.endings);
console.log("칭호:", stats.titles);
