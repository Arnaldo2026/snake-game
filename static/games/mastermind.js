// Mastermind – browser part: the board, the colour palette, the coach panel (Training), the other players'
// progress, sounds and the manual, in English or Italian (each player's own choice in the room).
// Rules, the secret and the coach's findings live on the server (games/mastermind.py); it sends codes and
// numbers, worded here.
(() => {
  // ================================================================== words, in two languages
  let LANG = "en";
  function langNow() {
    let v = null;
    try { v = localStorage.getItem("ui.lang"); } catch (e) {}
    if (v === "en" || v === "it") return v;
    return (navigator.language || "").toLowerCase().startsWith("it") ? "it" : "en";
  }

  const PEG = {
    red: { fill: "#ef4444", rim: "#991b1b", en: "red", it: "rosso" },
    blue: { fill: "#3b82f6", rim: "#1e3a8a", en: "blue", it: "blu" },
    green: { fill: "#22c55e", rim: "#14532d", en: "green", it: "verde" },
    yellow: { fill: "#facc15", rim: "#a16207", en: "yellow", it: "giallo" },
    white: { fill: "#f8fafc", rim: "#94a3b8", en: "white", it: "bianco" },
    black: { fill: "#111111", rim: "#9ca3af", en: "black", it: "nero" },
  };

  const TX = {
    en: {
      levels: { easy: "Easy", standard: "Standard" }, modes: { normal: "Normal", training: "Training" },
      guessN: "guess {n}/{m}", check: "Check ✓", clear: "Clear", show: "Show secret", hide: "Hide secret",
      showMulti: "Show secret (you'll be ranked after those who didn't peek)",
      pick: "Pick 4 pegs: tap a colour, it goes in the highlighted hole. Tap a hole to choose it or empty it.",
      pickKeys: "Keys: 1–{n} colours · ← → move · Backspace clear · Enter check",
      noRepeat: "Each colour only once in this game.",
      ruledOut: "⚠ This guess is already ruled out:", fitsNow: "✓ This guess fits every clue so far.",
      coach: "Coach", coachEmpty: "After each guess the coach tells you whether it was still possible, given the clues already on the board.",
      ok: "✓ Guess {n} fitted every clue so far.", bad: "⚠ Guess {n} could have been avoided – it couldn't be the code:",
      left: "{b} → {a} possible codes.", leftOne: "Only one code fits all the clues now – you can work it out!",
      cracked: "🎉 Cracked in {n}!", outOf: "Out of guesses – the code is shown at the top.",
      repeat: "You had already tried exactly this code in guess {j}.",
      goneProof: "{C} isn't in the code: guess {j} got no key pegs at all.",
      goneClues: "The clues had already shown that {c} isn't in the code.",
      spot: "{C} can't be in position {p}: no code that fits the clues has it there.",
      keep: "Position {p} had to be {c}: every code that fits the clues has it there.",
      conflict: "If it were the code, guess {j} would have scored {w} – it scored {g}.",
      fb: (b, w) => (b || w ? [b ? `${b} black` : "", w ? `${w} white` : ""].filter(Boolean).join(", ") : "nothing"),
      others: "Players", you: "You", solvedIn: "cracked in {n}", outGuesses: "not cracked", leftRoom: "left",
      playing: "{n} guesses", playing1: "1 guess", peeked: "peeked",
      waitOthers: "You're done – waiting for the others…", over: "The code", next: "Back to the room",
      nextIn: "back to the room in {n} s", ready: "{a}/{b} ready", starting: "Hiding the code…",
      secretHidden: "SECRET", tapCheck: "Check",
      keys: "1–{n} colour · ← → move · Backspace clear · Enter check{s} · ? rules · Esc exit", keysS: " · S secret",
      liveInfo: "{n} playing", lobbyStatus: { solved: "cracked in {n}", fail: "not cracked", play: "{n} guesses", play1: "1 guess" },
    },
    it: {
      levels: { easy: "Facile", standard: "Standard" }, modes: { normal: "Normale", training: "Allenamento" },
      guessN: "tentativo {n}/{m}", check: "Verifica ✓", clear: "Svuota", show: "Mostra il codice", hide: "Nascondi il codice",
      showMulti: "Mostra il codice (sarai classificato dopo chi non ha sbirciato)",
      pick: "Scegli 4 pioli: tocca un colore, va nel foro evidenziato. Tocca un foro per sceglierlo o svuotarlo.",
      pickKeys: "Tasti: 1–{n} colori · ← → sposta · Backspace svuota · Invio verifica",
      noRepeat: "In questa partita ogni colore solo una volta.",
      ruledOut: "⚠ Questo tentativo è già escluso:", fitsNow: "✓ Questo tentativo è compatibile con tutti gli indizi.",
      coach: "Allenatore", coachEmpty: "Dopo ogni tentativo l'allenatore ti dice se era ancora possibile, con gli indizi già sul tabellone.",
      ok: "✓ Il tentativo {n} era compatibile con tutti gli indizi.", bad: "⚠ Il tentativo {n} si poteva evitare – non poteva essere il codice:",
      left: "Codici possibili: {b} → {a}.", leftOne: "Ora un solo codice è compatibile con tutti gli indizi – puoi trovarlo!",
      cracked: "🎉 Scoperto in {n}!", outOf: "Tentativi finiti – il codice è in alto.",
      repeat: "Avevi già provato esattamente questo codice al tentativo {j}.",
      goneProof: "Il {c} non è nel codice: il tentativo {j} non ha avuto nessun piolo di risposta.",
      goneClues: "Gli indizi avevano già mostrato che il {c} non è nel codice.",
      spot: "Il {c} non può stare in posizione {p}: nessun codice compatibile con gli indizi lo ha lì.",
      keep: "In posizione {p} doveva esserci il {c}: tutti i codici compatibili con gli indizi lo hanno lì.",
      conflict: "Se fosse stato il codice, il tentativo {j} avrebbe avuto {w} – ha avuto {g}.",
      fb: (b, w) => (b || w ? [b ? `${b} ner${b > 1 ? "i" : "o"}` : "", w ? `${w} bianc${w > 1 ? "hi" : "o"}` : ""].filter(Boolean).join(", ") : "nessun piolo"),
      others: "Giocatori", you: "Tu", solvedIn: "scoperto in {n}", outGuesses: "non scoperto", leftRoom: "uscito",
      playing: "{n} tentativi", playing1: "1 tentativo", peeked: "ha sbirciato",
      waitOthers: "Hai finito – si aspettano gli altri…", over: "Il codice", next: "Torna alla stanza",
      nextIn: "si torna alla stanza tra {n} s", ready: "{a}/{b} pronti", starting: "Nascondo il codice…",
      secretHidden: "CODICE", tapCheck: "Verifica",
      keys: "1–{n} colore · ← → sposta · Backspace svuota · Invio verifica{s} · ? regole · Esc esci", keysS: " · S codice",
      liveInfo: "{n} in gioco", lobbyStatus: { solved: "scoperto in {n}", fail: "non scoperto", play: "{n} tentativi", play1: "1 tentativo" },
    },
  };
  function t(key, vars) {
    let s = TX[LANG][key];
    if (s === undefined) s = TX.en[key];
    if (typeof s !== "string") return s;
    for (const [k, v] of Object.entries(vars || {})) s = s.split(`{${k}}`).join(v);
    return s;
  }
  const cname = (g, c) => PEG[g.colours[c]][LANG];
  const Cap = s => s.charAt(0).toUpperCase() + s.slice(1);

  // ================================================================== local state: the row being composed
  let cur = [null, null, null, null], slot = 0, curFor = "";
  let hideSecret = false;
  let hits = [];
  let sizedFor = "", k = 1, cw = 0, ch = 0;
  let panelKey = "", wired = false;

  // board layout in board units (scaled to the screen)
  // sideways phones: the colour tray becomes a column right of the rows, so the rows get the full height
  const TOP = 8, SECRET_H = 70, RH = 46, GAP = 10, PAL_H = 76, COL_W = 74;
  const HX = [86, 138, 190, 242], HR = 16, FX = 306;
  let col = false, W = 360;
  const height = g => TOP + SECRET_H + g.max_rows * RH + (col ? GAP : GAP + PAL_H);
  const rowY = (g, i) => TOP + SECRET_H + (g.max_rows - 1 - i) * RH + RH / 2;    // row 1 at the bottom, like the real board
  const palY = g => height(g) - PAL_H / 2 - 4;

  function myBoard(g) { return g.me != null ? g.boards[g.me] : null; }
  function composing(g) {
    const b = myBoard(g);
    return g.phase === "playing" && b && !b.done;
  }

  // ================================================================== consistency (same rule as the server)
  function score(code, guess) {
    let black = 0;
    const a = {}, b = {};
    for (let i = 0; i < code.length; i++) {
      if (code[i] === guess[i]) black++;
      a[code[i]] = (a[code[i]] || 0) + 1;
      b[guess[i]] = (b[guess[i]] || 0) + 1;
    }
    let common = 0;
    for (const c in b) common += Math.min(b[c], a[c] || 0);
    return [black, common - black];
  }
  function liveCheck(g, b) {
    if (cur.some(c => c == null)) return null;
    if (!g.repeats && new Set(cur).size < cur.length) return { dup: true };
    for (let j = 0; j < b.rows.length; j++) {
      const r = b.rows[j];
      if (r.g.every((c, i) => c === cur[i])) return { repeat: j };
    }
    for (let j = 0; j < b.rows.length; j++) {
      const r = b.rows[j], w = score(cur, r.g);
      if (w[0] !== r.fb[0] || w[1] !== r.fb[1]) return { conflict: { row: j, would: w, got: r.fb } };
    }
    return { ok: true };
  }

  // ================================================================== sizing
  function resize(api, g) {
    const land = document.body.classList.contains("landscape");
    const side = !land && window.innerWidth >= 760;
    if (col !== land) { col = land; sizedFor = ""; }
    W = col ? 360 + COL_W : 360;
    const H = height(g);
    let availW, availH;
    if (land) ({ w: availW, h: availH } = api.space(600, 0));
    else if (side) { availW = Math.min(560, window.innerWidth - 32 - 340); availH = window.innerHeight - 150; }
    else { availW = Math.min(520, window.innerWidth - 32); availH = window.innerHeight - 130; }
    const s = Math.max(0.45, Math.min(availW / W, availH / H));
    const key = `${s.toFixed(3)}:${H}:${W}:${window.devicePixelRatio || 1}`;
    if (key === sizedFor) return;
    sizedFor = key;
    k = s; cw = Math.round(W * k); ch = Math.round(H * k);
    const dpr = window.devicePixelRatio || 1;
    api.canvas.style.width = cw + "px"; api.canvas.style.height = ch + "px";
    api.canvas.width = cw * dpr; api.canvas.height = ch * dpr;
    api.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // ================================================================== drawing helpers
  function rrect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function text(ctx, s, x, y, size, color, weight = 600, align = "center") {
    ctx.font = `${weight} ${Math.max(8, size * k)}px system-ui, -apple-system, Segoe UI, sans-serif`;
    ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "middle";
    ctx.fillText(s, x * k, y * k);
  }
  function hole(ctx, x, y, r) {
    ctx.beginPath(); ctx.arc(x * k, y * k, r * k, 0, Math.PI * 2);
    ctx.fillStyle = "#1c120a"; ctx.fill();
    ctx.lineWidth = Math.max(1, 1.2 * k); ctx.strokeStyle = "rgba(255,255,255,.08)"; ctx.stroke();
  }
  function peg(ctx, name, x, y, r, opts = {}) {
    const p = PEG[name];
    ctx.save();
    if (opts.dim) ctx.globalAlpha = 0.45;
    ctx.beginPath(); ctx.arc(x * k, (y + 1.5) * k, r * k, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0,0,0,.45)"; ctx.fill();                                   // shadow
    const gr = ctx.createRadialGradient((x - r * 0.35) * k, (y - r * 0.4) * k, r * 0.1 * k, x * k, y * k, r * k);
    gr.addColorStop(0, name === "black" ? "#6b7280" : "#ffffff");
    gr.addColorStop(0.35, p.fill); gr.addColorStop(1, name === "white" ? "#cbd5e1" : p.fill);
    ctx.beginPath(); ctx.arc(x * k, y * k, r * k, 0, Math.PI * 2);
    ctx.fillStyle = gr; ctx.fill();
    ctx.lineWidth = Math.max(1, 1.4 * k); ctx.strokeStyle = p.rim; ctx.stroke();
    ctx.restore();
  }
  function keyPegs(ctx, fb, x, y) {
    const spots = [[-8, -8], [8, -8], [-8, 8], [8, 8]];
    const list = [];
    for (let i = 0; i < fb[0]; i++) list.push("black");
    for (let i = 0; i < fb[1]; i++) list.push("white");
    spots.forEach(([dx, dy], i) => {
      if (list[i]) peg(ctx, list[i], x + dx, y + dy, 5.5);
      else hole(ctx, x + dx, y + dy, 2.6);
    });
  }

  // ================================================================== render
  function render(api) {
    LANG = api.lang ? api.lang() : "en";
    const st = api.st(), g = st.game, ctx = api.ctx;
    if (!g || !g.colours) return;
    resize(api, g);
    const b = myBoard(g);
    // a new match or a guess just sent: start a fresh row
    const rowKey = `${b ? b.n : -1}:${g.phase === "countdown" ? "c" : "p"}`;
    if (curFor !== rowKey) { cur = [null, null, null, null]; slot = 0; curFor = rowKey; }
    if (g.phase === "countdown") hideSecret = false;
    hits = [];

    // the wooden board
    ctx.clearRect(0, 0, cw, ch);
    ctx.fillStyle = "#0b1220"; ctx.fillRect(0, 0, cw, ch);
    const H = height(g);
    rrect(ctx, 4 * k, 2 * k, (W - 8) * k, (H - 4) * k, 16 * k);
    const wood = ctx.createLinearGradient(0, 0, cw, 0);
    wood.addColorStop(0, "#5a3a1f"); wood.addColorStop(0.5, "#7a5230"); wood.addColorStop(1, "#5a3a1f");
    ctx.fillStyle = wood; ctx.fill();

    // the secret, behind its shield
    const sy = TOP + SECRET_H / 2 - 4;
    const showing = g.secret && !(hideSecret && g.phase === "playing" && b && !b.done);
    rrect(ctx, 50 * k, (sy - 24) * k, 230 * k, 48 * k, 10 * k);
    ctx.fillStyle = showing ? "rgba(0,0,0,.25)" : "#1f2937"; ctx.fill();
    if (showing) {
      g.secret.forEach((c, i) => peg(ctx, g.colours[c], HX[i], sy, HR));
    } else {
      text(ctx, t("secretHidden"), 165, sy - 10, 11, "#94a3b8", 800);
      for (let i = 0; i < 4; i++) text(ctx, "?", HX[i], sy + 8, 20, "#64748b", 800);
    }
    if (g.secret && b && b.done) {
      text(ctx, b.solved ? "✓" : "✗", FX, sy, 26, b.solved ? "#4ade80" : "#f87171", 900);
    }
    ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillRect(20 * k, (TOP + SECRET_H - 6) * k, (W - 40) * k, 2 * k);

    // the rows: row 1 at the bottom, like the real board
    const rows = b ? b.rows : [];
    const active = composing(g) ? rows.length : -1;
    const check = b && active >= 0 ? liveCheck(g, b) : null;
    for (let i = 0; i < g.max_rows; i++) {
      const y = rowY(g, i);
      if (i === active) {
        rrect(ctx, 12 * k, (y - RH / 2 + 2) * k, (W - 24) * k, (RH - 4) * k, 10 * k);
        ctx.fillStyle = "rgba(253, 230, 138, .14)"; ctx.fill();
        ctx.lineWidth = Math.max(1, 1.5 * k); ctx.strokeStyle = "rgba(253, 230, 138, .5)"; ctx.stroke();
      }
      const r = rows[i];
      const bad = g.mode === "training" && r && r.an && !r.an.ok;
      text(ctx, String(i + 1), 34, y, 13, bad ? "#fca5a5" : i === active ? "#fde68a" : "rgba(255,255,255,.45)", 700);
      if (bad) text(ctx, "⚠", 52, y, 12, "#fca5a5", 700);
      for (let p = 0; p < 4; p++) {
        if (r) peg(ctx, g.colours[r.g[p]], HX[p], y, HR);
        else if (i === active && cur[p] != null) peg(ctx, g.colours[cur[p]], HX[p], y, HR);
        else hole(ctx, HX[p], y, 6.5);
        if (i === active) {
          if (p === slot) {
            ctx.beginPath(); ctx.arc(HX[p] * k, y * k, (HR + 4) * k, 0, Math.PI * 2);
            ctx.lineWidth = Math.max(1.5, 2.5 * k); ctx.strokeStyle = "#fde68a"; ctx.stroke();
          }
          hits.push({ kind: "hole", p, x: (HX[p] - 24) * k, y: (y - RH / 2) * k, w: 48 * k, h: RH * k });
        }
      }
      if (r) keyPegs(ctx, r.fb, FX, y);
      else if (i === active && check && !check.dup) {
        // the row is full: the key-peg spot becomes the Check button
        ctx.beginPath(); ctx.arc(FX * k, y * k, 17 * k, 0, Math.PI * 2);
        ctx.fillStyle = g.mode === "training" && !check.ok ? "#b45309" : "#16a34a"; ctx.fill();
        text(ctx, "✓", FX, y + 1, 20, "#fff", 900);
        hits.push({ kind: "check", x: (FX - 24) * k, y: (y - RH / 2) * k, w: 48 * k, h: RH * k });
      } else keyPegs(ctx, [0, 0], FX, y);
    }

    // the palette
    const n = g.colours.length, r0 = n <= 2 ? 24 : 21;
    if (col) {
      // a column right of the rows, its lowest colour level with row 1
      const top = TOP + SECRET_H, bottom = height(g) - GAP, step = Math.min(64, (bottom - top) / n);
      const cx = 360 + COL_W / 2 - 14;
      rrect(ctx, (cx - 32) * k, (bottom - step * n - 4) * k, 64 * k, (step * n + 4) * k, 12 * k);
      ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.fill();
      for (let c = 0; c < n; c++) {
        const y = bottom - step * (n - c - 0.5) - 6;
        const used = !g.repeats && cur.includes(c);
        peg(ctx, g.colours[c], cx, y, r0, { dim: !composing(g) || used });
        text(ctx, String(c + 1), cx + r0 + 8, y, 10, "rgba(255,255,255,.5)", 700);
        if (composing(g)) hits.push({ kind: "colour", c, x: (cx - 34) * k, y: (y - step / 2) * k, w: 68 * k, h: step * k });
      }
    } else {
      const py = palY(g);
      rrect(ctx, 12 * k, (py - PAL_H / 2 + 6) * k, (W - 24) * k, (PAL_H - 12) * k, 12 * k);
      ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.fill();
      const step = n <= 2 ? 90 : (W - 40) / n;
      for (let c = 0; c < n; c++) {
        const x = n <= 2 ? W / 2 + (c - 0.5) * step : 20 + step * (c + 0.5);
        const used = !g.repeats && cur.includes(c);
        peg(ctx, g.colours[c], x, py - 6, r0, { dim: !composing(g) || used });
        text(ctx, String(c + 1), x, py + r0 + 2, 10, "rgba(255,255,255,.5)", 700);
        if (composing(g)) hits.push({ kind: "colour", c, x: (x - step / 2) * k, y: (py - PAL_H / 2) * k, w: step * k, h: PAL_H * k });
      }
    }

    // top bar, keys line, centre message
    api.$("chips").innerHTML = "";
    const lv = `${t("levels")[g.level]}${g.mode === "training" ? " · " + t("modes").training : ""}`;
    api.$("timer").textContent = b ? `${lv} · ${t("guessN", { n: Math.min(b.n + (b.done ? 0 : 1), g.max_rows), m: g.max_rows })}` : lv;
    api.$("keysHelp").textContent = t("keys", { n, s: g.mode === "training" ? t("keysS") : "" });
    let big = "", small = "", dim = false;
    if (st.state === "lobby" && st.results) { big = (st.results.titles && st.results.titles[LANG]) || st.results.title; dim = true; }
    else if (g.phase === "countdown") big = t("starting");
    api.setMessage(big, small, false, dim);

    renderPanel(api, g);
  }

  // ================================================================== the panel: buttons, coach, players
  const STYLE = `<style>
    @media (min-width: 760px) {
      body:not(.landscape) #stage:has(.mm-wrap) { flex-direction: row; align-items: flex-start; justify-content: center; gap: 16px; }
      body:not(.landscape) #gamePanel:has(.mm-wrap) { width: 320px; max-width: 320px; flex: none;
        max-height: calc(100vh - 120px); overflow-y: auto; }
    }
    /* sideways phone: the panel starts under the floating title and buttons */
    body.landscape #gamePanel:has(.mm-wrap) { align-self: flex-start; padding-top: var(--mm-top, 64px);
      max-height: 100vh; box-sizing: border-box; }
    .mm-wrap { display: flex; flex-direction: column; gap: 8px; font-size: 14px; }
    .mm-row { display: flex; gap: 6px; flex-wrap: wrap; } .mm-row button { flex: 1 1 0; padding: 10px 8px; font-size: 15px; }
    .mm-info { color: var(--muted); font-size: 12px; }
    .mm-head { font-weight: 700; font-size: 15px; }
    .mm-live { border-radius: 8px; padding: 8px 10px; font-size: 13px; line-height: 1.35; }
    .mm-live.bad { background: rgba(180, 83, 9, .18); border-left: 3px solid #f59e0b; }
    .mm-live.good { background: rgba(22, 163, 74, .14); border-left: 3px solid #22c55e; }
    .mm-coach { display: flex; flex-direction: column; gap: 6px; }
    .mm-note { border-radius: 8px; padding: 7px 10px; font-size: 13px; line-height: 1.35; background: rgba(255,255,255,.04);
               border-left: 3px solid #334155; }
    .mm-note.bad { border-left-color: #f59e0b; background: rgba(245, 158, 11, .08); }
    .mm-note.good { border-left-color: #22c55e; }
    .mm-note.win { border-left-color: #facc15; background: rgba(250, 204, 21, .10); font-weight: 700; }
    .mm-note ul { margin: 4px 0 0 0; padding: 0 0 0 18px; list-style: disc; }
    .mm-note li { display: list-item; margin: 3px 0; padding: 0; background: none; border: 0; border-radius: 0; }
    .mm-note .mm-left { color: var(--muted); font-size: 12px; margin-top: 3px; }
    .mm-pl { display: flex; align-items: center; gap: 8px; font-size: 13px; padding: 3px 0; border-top: 1px solid var(--line); }
    .mm-pl .dot { width: 10px; height: 10px; border-radius: 50%; flex: none; }
    .mm-pl .nm { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .mm-kp { display: inline-flex; gap: 2px; } .mm-kp i { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
    .mm-kp i.b { background: #111; box-shadow: 0 0 0 1px #9ca3af; } .mm-kp i.w { background: #f8fafc; }
    .mm-code { display: inline-flex; gap: 3px; vertical-align: middle; }
    .mm-code i { width: 14px; height: 14px; border-radius: 50%; display: inline-block; box-shadow: 0 0 0 1px rgba(0,0,0,.4) inset; }
  </style>`;

  const codeHtml = (g, code) => `<span class="mm-code">${code.map(c =>
    `<i style="background:${PEG[g.colours[c]].fill};box-shadow:0 0 0 1px ${PEG[g.colours[c]].rim}" title="${cname(g, c)}"></i>`).join("")}</span>`;
  const kpHtml = fb => `<span class="mm-kp">${"<i class=\"b\"></i>".repeat(fb[0])}${"<i class=\"w\"></i>".repeat(fb[1])}</span>`;

  function why(g, an) {
    if (an.repeat != null) return [t("repeat", { j: an.repeat + 1 })];      // that says it all
    const items = [];
    for (const [c, j] of an.gone || []) {
      items.push(j >= 0 ? t("goneProof", { C: Cap(cname(g, c)), c: cname(g, c), j: j + 1 }) : t("goneClues", { c: cname(g, c) }));
    }
    for (const [p, c] of an.spots || []) items.push(t("spot", { C: Cap(cname(g, c)), c: cname(g, c), p: p + 1 }));
    for (const [p, c] of an.keep || []) items.push(t("keep", { p: p + 1, c: cname(g, c) }));
    for (const cf of (an.conflicts || []).slice(0, items.length ? 1 : 2)) {
      items.push(t("conflict", { j: cf.row + 1, w: TX[LANG].fb(...cf.would), g: TX[LANG].fb(...cf.got) }));
    }
    return items;
  }

  function coachNotes(api, g, b) {
    const out = [];
    b.rows.forEach((r, i) => {
      if (r.fb[0] === 4) { out.push(`<div class="mm-note win">${t("cracked", { n: i + 1 })}</div>`); return; }
      if (!r.an) return;
      const left = r.after === 1 ? t("leftOne") : t("left", { b: r.an.before, a: r.after });
      if (r.an.ok) {
        out.push(`<div class="mm-note good">${t("ok", { n: i + 1 })} ${codeHtml(g, r.g)} → ${kpHtml(r.fb)}<div class="mm-left">${left}</div></div>`);
      } else {
        const list = why(g, r.an).map(s => `<li>${api.esc(s)}</li>`).join("");
        out.push(`<div class="mm-note bad">${t("bad", { n: i + 1 })} ${codeHtml(g, r.g)}<ul>${list}</ul><div class="mm-left">${left}</div></div>`);
      }
    });
    if (b.done && !b.solved) out.push(`<div class="mm-note">${t("outOf")}</div>`);
    return out.reverse().join("");          // newest first
  }

  function renderPanel(api, g) {
    const panel = api.$("gamePanel");
    const st = api.st();
    if (st.state !== "match" || !g.boards) {
      if (panel.innerHTML) { panel.innerHTML = ""; panelKey = ""; sizedFor = ""; }
      return;
    }
    const b = myBoard(g);
    const training = g.mode === "training";
    const multi = g.boards.length > 1;
    const check = b && composing(g) ? liveCheck(g, b) : null;
    const key = JSON.stringify([LANG, g.phase, g.boards.map(x => [x.n, x.done, x.solved, x.peeked, x.left]), cur, slot,
                                hideSecret, !!g.secret, g.pause_left, g.ready, check, b && b.rows.length]);
    if (key === panelKey) return;
    panelKey = key;
    let html = "";

    if (b && composing(g)) {
      const full = cur.every(c => c != null);
      html += `<div class="mm-row">
        <button data-mm="check" class="primary" ${full && !(check && check.dup) ? "" : "disabled"}>${t("check")}</button>
        <button data-mm="clear" ${cur.some(c => c != null) ? "" : "disabled"}>${t("clear")}</button></div>`;
      if (check && check.dup) html += `<div class="mm-live bad">${t("noRepeat")}</div>`;
      else if (training && check && !check.ok) {
        const an = check.repeat != null ? { repeat: check.repeat } : { conflicts: [check.conflict] };
        html += `<div class="mm-live bad">${t("ruledOut")} ${api.esc(why(g, an)[0] || "")}</div>`;
      } else if (training && check && check.ok && b.rows.length) html += `<div class="mm-live good">${t("fitsNow")}</div>`;
      else if (!b.rows.length) html += `<div class="mm-info">${t("pick")}<br>${t("pickKeys", { n: g.colours.length })}</div>`;
    }
    if (training && b && g.phase === "playing" && !b.done) {
      const label = g.secret ? (hideSecret ? t("show") : t("hide")) : multi ? t("showMulti") : t("show");
      html += `<div class="mm-row"><button data-mm="secret">${label}</button></div>`;
    }
    if (b && b.done && g.phase === "playing") html += `<div class="mm-info">${t("waitOthers")}</div>`;
    if (g.phase === "over" && g.secret) {
      const waiting = g.boards.filter(x => !x.left).length;
      html += `<div class="mm-live good"><b>${t("over")}</b> ${codeHtml(g, g.secret)}</div>
        <div class="mm-row"><button data-mm="ready" class="primary" ${g.ready.includes(g.me) ? "disabled" : ""}>${t("next")}</button></div>
        <div class="mm-info">${g.pause_left != null ? t("nextIn", { n: g.pause_left }) : ""}${multi ? " · " + t("ready", { a: g.ready.length, b: waiting }) : ""}</div>`;
    }

    if (training && b) {
      html += `<div class="mm-head">${t("coach")}</div>
        <div class="mm-coach">${b.rows.length ? coachNotes(api, g, b) : `<div class="mm-info">${t("coachEmpty")}</div>`}</div>`;
    } else if (b && b.done && b.solved) {
      html += `<div class="mm-note win">${t("cracked", { n: b.n })}</div>`;
    }

    if (multi) {
      html += `<div class="mm-head">${t("others")}</div>` + g.boards.map((x, i) => {
        const last = x.rows.length ? x.rows[x.rows.length - 1].fb : null;
        const what = x.left ? t("leftRoom") : x.solved ? t("solvedIn", { n: x.n }) : x.done ? t("outGuesses") : t(x.n === 1 ? "playing1" : "playing", { n: x.n });
        return `<div class="mm-pl"><span class="dot" style="background:${x.color}"></span>
          <span class="nm">${i === g.me ? t("you") : api.esc(x.name)}${x.peeked ? ` <span class="mm-info">👁 ${t("peeked")}</span>` : ""}</span>
          ${last && !x.solved ? kpHtml(last) : ""}<span class="mm-info">${what}</span></div>`;
      }).join("");
    }

    const hr = api.$("hudRight");
    if (document.body.classList.contains("landscape") && hr) panel.style.setProperty("--mm-top", Math.ceil(hr.getBoundingClientRect().bottom) + 4 + "px");
    const before = panel.offsetHeight;
    panel.innerHTML = `${STYLE}<div class="mm-wrap">${html}</div>`;
    if (panel.offsetHeight !== before && document.body.classList.contains("landscape")) sizedFor = "";
  }

  // ================================================================== actions
  function place(api, c) {
    const g = api.st().game;
    if (!composing(g) || c < 0 || c >= g.colours.length) return false;
    if (!g.repeats && cur.includes(c) && cur[slot] !== c) return false;
    cur[slot] = c;
    api.tone(700 + c * 90, 0, 0.05, "triangle", 0.06);
    const next = [1, 2, 3, 4].map(d => (slot + d) % 4).find(i => cur[i] == null);
    if (next != null) slot = next;
    render(api);
    return true;
  }
  function clearSlot(api) {
    const g = api.st().game;
    if (!composing(g)) return false;
    if (cur[slot] == null) {
      const last = [3, 2, 1, 0].find(i => cur[i] != null);
      if (last == null) return true;
      slot = last;
    }
    cur[slot] = null;
    render(api);
    return true;
  }
  function submit(api) {
    const g = api.st().game, b = myBoard(g);
    if (!composing(g) || cur.some(c => c == null)) return false;
    if (!g.repeats && new Set(cur).size < 4) return false;
    api.input({ action: "guess", code: cur.slice() });
    return true;
  }
  function act(api, what) {
    const g = api.st().game;
    if (what === "check") return submit(api);
    if (what === "clear") { cur = [null, null, null, null]; slot = 0; render(api); return true; }
    if (what === "ready") { if (g.phase === "over") api.input({ action: "ready" }); return true; }
    if (what === "secret") {
      if (g.mode !== "training") return false;
      if (g.secret) hideSecret = !hideSecret;
      else { hideSecret = false; api.input({ action: "reveal" }); }
      render(api);
      return true;
    }
    return false;
  }

  function wire(api) {
    if (wired) return;
    wired = true;
    api.$("gamePanel").addEventListener("click", e => {
      const btn = e.target.closest("button[data-mm]");
      const st = api.st();
      if (!btn || !st || st.game_id !== "mastermind") return;
      btn.blur();
      act(api, btn.dataset.mm);
    });
  }

  function onPointer(api, x, y) {
    const g = api.st().game;
    for (const h of hits) {
      if (x < h.x || x > h.x + h.w || y < h.y || y > h.y + h.h) continue;
      if (h.kind === "colour") return place(api, h.c);
      if (h.kind === "check") return submit(api);
      if (h.kind === "hole") {
        if (slot === h.p && cur[h.p] != null) cur[h.p] = null;     // tap the chosen hole again: empty it
        slot = h.p;
        render(api);
        return true;
      }
    }
    return false;
  }

  function onKey(api, key) {
    const g = api.st().game;
    if (!g || g.me == null) return false;
    if (g.phase === "over") {
      if (key === "Enter" || key === "n" || key === " ") return act(api, "ready");
      return false;
    }
    if (key === "s" && g.mode === "training") return act(api, "secret");
    if (!composing(g)) return false;
    if (/^[1-9]$/.test(key)) return place(api, +key - 1);
    if (key === "ArrowLeft") { slot = (slot + 3) % 4; render(api); return true; }
    if (key === "ArrowRight") { slot = (slot + 1) % 4; render(api); return true; }
    if (key === "Backspace" || key === "Delete") return clearSlot(api);
    if (key === "Enter") return submit(api);
    return false;
  }

  // ================================================================== sounds
  function sounds(api, prev, next) {
    const pg = prev.game, ng = next.game;
    if (!pg || !ng || !pg.ev || !ng.ev || next.game_id !== "mastermind") return false;
    const mb = ng.me != null ? ng.boards[ng.me] : null, pb = pg.me != null && pg.boards ? pg.boards[pg.me] : null;
    if (mb && pb && mb.n > pb.n) {
      const fb = mb.rows[mb.rows.length - 1].fb;
      if (fb[0] === 4) [523, 659, 784, 1047].forEach((f, i) => api.tone(f, i * 0.1, 0.16, "triangle", 0.1));
      else {
        let d = 0.05;
        for (let i = 0; i < fb[0]; i++, d += 0.09) api.tone(520, d, 0.06, "square", 0.04);
        for (let i = 0; i < fb[1]; i++, d += 0.09) api.tone(1040, d, 0.06, "square", 0.035);
        if (!fb[0] && !fb[1]) api.tone(200, 0.05, 0.12, "sine", 0.06);
        if (mb.done) api.tone(330, d + 0.1, 0.3, "sine", 0.07, 160);
      }
    }
    if (ng.secret && !pg.secret && mb && mb.peeked && !mb.done) api.tone(900, 0, 0.08, "sine", 0.05);
    return false;
  }

  function liveInfo(st) {
    LANG = langNow();
    const g = st.game;
    return g && g.boards ? t("liveInfo", { n: g.boards.filter(b => !b.left && !b.done).length }) : "";
  }
  function status(st, pid) {
    LANG = langNow();
    const b = st.game && st.game.boards ? st.game.boards.find(x => x.pid === pid) : null;
    if (!b) return "";
    const s = TX[LANG].lobbyStatus;
    return b.solved ? s.solved.replace("{n}", b.n) : b.done ? s.fail : b.n === 1 ? s.play1 : s.play.replace("{n}", b.n);
  }

  // ================================================================== manual
  function manualEn() {
    return `
      <h3>The aim</h3>
      <p>The computer hides a code of <b>4 pegs</b>. Find it in as few guesses as you can, before the rows run out.
      Everybody in the room tries to crack the <b>same code</b> on their own board: fewest guesses wins, and the quicker
      player breaks a tie.</p>
      <h3>Levels</h3>
      <ul><li><b>Easy – black &amp; white</b>: the code uses only black and white pegs, so you only have to find which
      places are black and which are white (16 possible codes).</li>
      <li><b>Standard</b>: 4 pegs from 6 colours – red, blue, green, yellow, white and black – as on the original
      1970s board (1,296 possible codes, or 360 when repeated colours are not allowed).</li></ul>
      <h3>Placing a guess</h3>
      <p>Tap a colour in the tray at the bottom: it goes in the highlighted hole of your current row and the highlight
      moves on. Tap a hole to choose it; tap it again to empty it. When the row is full, the key-peg spot on its right
      becomes a green <b>✓</b>: tap it (or <b>Check</b>, or Enter) to submit. On a keyboard: <b>1–6</b> colours,
      <b>← →</b> move, <b>Backspace</b> clear.</p>
      <h3>Reading the key pegs</h3>
      <ul><li>a <b>black</b> key peg: one of your pegs is the right colour <b>in the right place</b>;</li>
      <li>a <b>white</b> key peg: one of your pegs is the right colour but <b>in the wrong place</b>;</li>
      <li>no key peg: that colour isn't there (or not that many times).</li></ul>
      <p>The key pegs don't say <i>which</i> of your pegs they refer to – working that out is the game.
      Four black key pegs: cracked!</p>
      <h3>Training</h3>
      <p>The <b>Show secret</b> button lifts the shield (and <b>Hide secret</b> puts it back). With other players in the
      room, peeking ranks you after everyone who didn't.</p>
      <p>The <b>coach</b> beside the board looks only at the clues already on your board – never at the secret – and
      after each guess says whether it <b>could still have been the code</b>. When it couldn't, it explains why: a
      colour already proven missing, a peg in a place no possible code allows, a place that had to keep a certain
      colour, or an earlier guess that would have scored differently had this been the code. It also tells you how
      many codes still fit the clues. While you compose a row, a yellow note warns you <i>before</i> you check if the
      row is already ruled out.</p>
      <h3>A good way to play</h3>
      <p>Make every guess one that could still be the code: then each answer cuts the possibilities down. With the
      Standard level a strong start is two colours twice each (e.g. red-red-blue-blue): the classic computer
      strategy always cracks the code in at most five guesses.</p>`;
  }
  function manualIt() {
    return `
      <h3>Lo scopo</h3>
      <p>Il computer nasconde un codice di <b>4 pioli</b>. Scoprilo con meno tentativi possibile, prima che finiscano le
      righe. Tutti nella stanza cercano di scoprire lo <b>stesso codice</b>, ognuno sul proprio tabellone: vince chi usa
      meno tentativi; a parità, chi è più veloce.</p>
      <h3>Livelli</h3>
      <ul><li><b>Facile – bianco e nero</b>: il codice usa solo pioli bianchi e neri, quindi devi solo capire quali
      posizioni sono nere e quali bianche (16 codici possibili).</li>
      <li><b>Standard</b>: 4 pioli tra 6 colori – rosso, blu, verde, giallo, bianco e nero – come sul tabellone originale
      degli anni '70 (1.296 codici possibili, 360 se i colori ripetuti non sono ammessi).</li></ul>
      <h3>Comporre un tentativo</h3>
      <p>Tocca un colore nella vaschetta in basso: va nel foro evidenziato della riga corrente e l'evidenziazione passa al
      foro successivo. Tocca un foro per sceglierlo; toccalo di nuovo per svuotarlo. Quando la riga è piena, a destra
      compare un <b>✓</b> verde: toccalo (oppure <b>Verifica</b>, o Invio) per confermare. Da tastiera: <b>1–6</b> colori,
      <b>← →</b> sposta, <b>Backspace</b> svuota.</p>
      <h3>Leggere i pioli di risposta</h3>
      <ul><li>un piolo <b>nero</b>: uno dei tuoi pioli è del colore giusto <b>nel posto giusto</b>;</li>
      <li>un piolo <b>bianco</b>: uno dei tuoi pioli è del colore giusto ma <b>nel posto sbagliato</b>;</li>
      <li>nessun piolo: quel colore non c'è (o non così tante volte).</li></ul>
      <p>I pioli di risposta non dicono <i>a quale</i> dei tuoi pioli si riferiscono – capirlo è il gioco.
      Quattro pioli neri: codice scoperto!</p>
      <h3>Allenamento</h3>
      <p>Il pulsante <b>Mostra il codice</b> alza lo schermo (e <b>Nascondi il codice</b> lo rimette). Con altri giocatori
      nella stanza, chi sbircia viene classificato dopo tutti quelli che non l'hanno fatto.</p>
      <p>L'<b>allenatore</b> accanto al tabellone guarda solo gli indizi già sul tuo tabellone – mai il codice segreto – e
      dopo ogni tentativo ti dice se <b>poteva ancora essere il codice</b>. Quando non poteva, spiega perché: un colore già
      dimostrato assente, un piolo in una posizione che nessun codice possibile permette, una posizione che doveva
      mantenere un certo colore, oppure un tentativo precedente che avrebbe avuto una risposta diversa se questo fosse
      stato il codice. Ti dice anche quanti codici sono ancora compatibili con gli indizi. Mentre componi una riga, una
      nota gialla ti avvisa <i>prima</i> di verificare se la riga è già esclusa.</p>
      <h3>Un buon modo di giocare</h3>
      <p>Fai sempre un tentativo che potrebbe ancora essere il codice: così ogni risposta riduce le possibilità. Al
      livello Standard un buon inizio è due colori ripetuti due volte (per esempio rosso-rosso-blu-blu): la strategia
      classica del computer scopre sempre il codice in cinque tentativi al massimo.</p>`;
  }
  function manual(api) { LANG = api.lang ? api.lang() : "en"; return LANG === "it" ? manualIt() : manualEn(); }

  const tools = [{ id: "rules", label: "📖", title: "How to play · Come si gioca", key: "?" }];
  function onTool(api, id) { if (id === "rules") api.openManual(); }
  const controls = { hold: false, swipe: false, keys: {}, pad: { buttons: [] }, help: "" };

  window.GAMES = window.GAMES || {};
  window.GAMES.mastermind = {
    render(api) { wire(api); render(api); }, sounds,
    liveInfo, status, controls, tools, onTool, manual, languages: ["en", "it"],
    onKey, onPointer, onResize() { sizedFor = ""; },
  };
})();
