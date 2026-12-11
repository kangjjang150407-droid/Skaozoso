// 사용법: node tools/build.mjs
//  - workshop/scenarios/*.json 을 모두 검증
//  - workshop/index.json (커뮤니티 목록) 생성
//  - js/builtin.js (기본 내장 시나리오) 생성
// 오류가 있으면 종료 코드 1 (GitHub Actions 에서 PR 검사에 사용)
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const Scenario = require(path.join(root, "js/scenario.js"));

const BUILTIN = ["gray-city-life"]; // 게임에 기본 포함할 시나리오 id
const dir = path.join(root, "workshop/scenarios");
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
let failed = false;
const index = [];
const builtin = [];
const ids = new Set();

for (const f of files) {
  let s;
  try { s = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")); }
  catch (e) { console.error(`✖ ${f}: JSON 문법 오류 — ${e.message}`); failed = true; continue; }
  const { errors, warnings } = Scenario.validate(s);
  if (`${s.id}.json` !== f) errors.push(`파일 이름은 "${s.id}.json" 이어야 합니다.`);
  if (ids.has(s.id)) errors.push(`id "${s.id}" 가 다른 시나리오와 겹칩니다.`);
  ids.add(s.id);
  warnings.forEach((w) => console.warn(`⚠ ${f}: ${w}`));
  if (errors.length) { errors.forEach((e) => console.error(`✖ ${f}: ${e}`)); failed = true; continue; }
  console.log(`✔ ${f}`);
  index.push({
    id: s.id, title: s.title, author: s.author || "", version: s.version || "1.0.0",
    description: s.description || "", tags: s.tags || [],
    tiles: s.board.length, combats: s.board.filter((t) => t.type === "combat").length, titles: (s.titles || []).length,
    file: `workshop/scenarios/${f}`,
  });
  if (BUILTIN.includes(s.id)) builtin.push(s);
}

if (failed) { console.error("\n검증 실패 — 위 오류를 고쳐 주세요."); process.exit(1); }

fs.writeFileSync(path.join(root, "workshop/index.json"), JSON.stringify({ updated: new Date().toISOString().slice(0, 10), scenarios: index }, null, 2) + "\n");
fs.writeFileSync(path.join(root, "js/builtin.js"),
  "/* 자동 생성 파일 — node tools/build.mjs 로 다시 만드세요. 직접 수정하지 마세요. */\n" +
  "window.LG = window.LG || {};\nwindow.LG.BUILTIN_SCENARIOS = " + JSON.stringify(builtin) + ";\n");
console.log(`\n시나리오 ${index.length}개 · 기본 내장 ${builtin.length}개 생성 완료`);
