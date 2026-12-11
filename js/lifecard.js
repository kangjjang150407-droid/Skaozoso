/*
 * 인생 카드 — 한 판 동안 산 인생을 PNG 이미지로 저장
 */
(function (root) {
  const LG = (root.LG = root.LG || {});

  const W = 1080, H = 1350;
  const FONT = '"Noto Sans KR", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
  const GRADE_COLOR = { S: "#ffcc4d", A: "#c27cff", B: "#5aa9ff", C: "#5fbf7f", D: "#b9b2a3" };
  const RARITY_COLOR = { common: "#b9b2a3", rare: "#5aa9ff", epic: "#c27cff", legend: "#ffcc4d" };

  function wrap(ctx, text, maxWidth) {
    const lines = [];
    for (const para of String(text || "").split("\n")) {
      let line = "";
      for (const ch of para) {
        if (ctx.measureText(line + ch).width > maxWidth && line) { lines.push(line); line = ch; }
        else line += ch;
      }
      lines.push(line);
    }
    return lines;
  }

  function draw(game, p) {
    const S = game.scenario;
    const c = document.createElement("canvas");
    c.width = W; c.height = H;
    const ctx = c.getContext("2d");

    // 배경
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#1c1714"); g.addColorStop(1, "#0d0b0a");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "#8a6d3b"; ctx.lineWidth = 4; ctx.strokeRect(24, 24, W - 48, H - 48);
    ctx.strokeStyle = "#3a2f25"; ctx.lineWidth = 1; ctx.strokeRect(36, 36, W - 72, H - 72);
    ctx.fillStyle = p.color; ctx.fillRect(36, 36, W - 72, 10);

    let y = 100;
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#8a6d3b"; ctx.font = `600 26px ${FONT}`;
    ctx.fillText(`인생 기록 · ${S.title}`, 72, y);

    // 칭호 + 이름
    y += 70;
    if (p.title) {
      ctx.fillStyle = "#d9b26a"; ctx.font = `600 32px ${FONT}`;
      ctx.fillText(`「${p.title}」`, 66, y); y += 62;
    }
    ctx.fillStyle = "#f3ead8"; ctx.font = `800 72px ${FONT}`;
    ctx.fillText(p.name, 72, y);
    ctx.textAlign = "right"; ctx.fillStyle = GRADE_COLOR[p.grade] || "#b9b2a3"; ctx.font = `800 96px ${FONT}`;
    ctx.fillText(p.grade, W - 72, y); ctx.font = `400 22px ${FONT}`; ctx.fillStyle = "#8f877a";
    ctx.fillText(`점수 ${p.score.toLocaleString()}`, W - 72, y + 40); ctx.textAlign = "left";
    y += 50;
    ctx.fillStyle = "#b9b2a3"; ctx.font = `400 30px ${FONT}`;
    ctx.fillText(`${game.careerName(p)} · 최종 재산 ${game.money(p.money)}`, 72, y);

    // 엔딩
    y += 50;
    ctx.fillStyle = "rgba(138,109,59,0.15)"; ctx.fillRect(72, y, W - 144, 170);
    ctx.fillStyle = "#d9b26a"; ctx.font = `700 36px ${FONT}`;
    ctx.fillText(`엔딩 — ${p.endingObj.title}`, 96, y + 52);
    ctx.fillStyle = "#e6dcc7"; ctx.font = `400 26px ${FONT}`;
    wrap(ctx, p.endingObj.text, W - 200).slice(0, 3).forEach((l, i) => ctx.fillText(l, 96, y + 96 + i * 34));
    y += 200;

    // 스탯
    const st = [
      ["합 승리", p.stats.clashWins], ["처치", p.stats.kills], ["전투", `${p.stats.combatsWon}승 ${p.stats.combatsLost}패`],
      ["패닉", p.stats.panics], ["HP", `${p.hp}/${p.maxHp}`], ["정신력", p.sanity],
    ];
    const cw = (W - 144) / 3;
    st.forEach(([k, v], i) => {
      const x = 72 + (i % 3) * cw, yy = y + Math.floor(i / 3) * 92;
      ctx.fillStyle = "#1f1a16"; ctx.fillRect(x + 4, yy, cw - 8, 80);
      ctx.fillStyle = "#8f877a"; ctx.font = `400 22px ${FONT}`; ctx.fillText(k, x + 22, yy + 30);
      ctx.fillStyle = "#f3ead8"; ctx.font = `700 32px ${FONT}`; ctx.fillText(String(v), x + 22, yy + 66);
    });
    y += 200;

    // 재산 그래프
    const track = p.moneyTrack.length > 1 ? p.moneyTrack : [p.money, p.money];
    const gh = 130, gw = W - 144;
    const mn = Math.min(0, ...track), mx = Math.max(1, ...track);
    ctx.fillStyle = "#8f877a"; ctx.font = `400 22px ${FONT}`; ctx.fillText("재산 변화", 72, y);
    y += 14;
    ctx.strokeStyle = "#3a2f25"; ctx.lineWidth = 1;
    const zy = y + gh - ((0 - mn) / (mx - mn)) * gh;
    ctx.beginPath(); ctx.moveTo(72, zy); ctx.lineTo(72 + gw, zy); ctx.stroke();
    ctx.strokeStyle = p.color; ctx.lineWidth = 4; ctx.beginPath();
    track.forEach((v, i) => {
      const x = 72 + (i / (track.length - 1)) * gw, yy = y + gh - ((v - mn) / (mx - mn)) * gh;
      i ? ctx.lineTo(x, yy) : ctx.moveTo(x, yy);
    });
    ctx.stroke();
    y += gh + 50;

    // 인생 타임라인
    ctx.fillStyle = "#8f877a"; ctx.font = `400 22px ${FONT}`; ctx.fillText("인생 타임라인", 72, y);
    y += 16;
    const room = Math.floor((H - 200 - y) / 40);
    let hist = p.history;
    if (hist.length > room) hist = hist.slice(0, Math.ceil(room / 2) - 1).concat([{ turn: "", icon: "⋯", text: "" }], hist.slice(-(Math.floor(room / 2))));
    ctx.font = `400 25px ${FONT}`;
    hist.forEach((h, i) => {
      const yy = y + 34 + i * 40;
      ctx.fillStyle = "#6f6659"; ctx.fillText(h.turn !== "" ? `T${h.turn}` : "", 72, yy);
      ctx.fillStyle = "#e6dcc7"; ctx.fillText(`${h.icon} ${h.text}`.slice(0, 40), 150, yy);
    });

    // 획득 칭호
    const tt = (p.newTitles || []).slice(0, 6);
    if (tt.length) {
      let x = 72;
      const yy = H - 120;
      ctx.font = `600 22px ${FONT}`;
      for (const t of tt) {
        const w = ctx.measureText(t.name).width + 30;
        if (x + w > W - 72) break;
        ctx.strokeStyle = RARITY_COLOR[t.rarity || "common"]; ctx.lineWidth = 2; ctx.strokeRect(x, yy - 28, w, 40);
        ctx.fillStyle = RARITY_COLOR[t.rarity || "common"]; ctx.fillText(t.name, x + 15, yy);
        x += w + 12;
      }
    }

    // 푸터
    ctx.fillStyle = "#5c5348"; ctx.font = `400 20px ${FONT}`;
    ctx.fillText("Limbus Company 비공식 팬게임 · 인생 게임 워크샵 · 비영리/무료", 72, H - 56);
    ctx.textAlign = "right"; ctx.fillText(new Date().toLocaleDateString("ko-KR"), W - 72, H - 56); ctx.textAlign = "left";
    return c;
  }

  function download(game, p) {
    const c = draw(game, p);
    const name = `인생카드_${S_safe(game.scenario.title)}_${S_safe(p.name)}.png`;
    c.toBlob((blob) => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, "image/png");
  }

  function S_safe(s) { return String(s).replace(/[\\/:*?"<>|\s]+/g, "_").slice(0, 30); }

  LG.LifeCard = { draw, download };
})(typeof window !== "undefined" ? window : globalThis);
