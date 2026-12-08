// Builds the profile images and the "Now Building" table.
//
//   assets/hero-{day,night}.svg    name card with an octagram made of mosaic tiles
//   assets/mosaic-{day,night}.svg  the last 12 months of contributions laid as tiles,
//                                  with a strip of language tiles underneath
//   README.md                      the table between <!-- recent:start --> and <!-- recent:end -->
//
// Node 18+, no dependencies. Runs daily from .github/workflows/profile.yml.
// Locally:  node scripts/build_profile.mjs        (GITHUB_TOKEN is optional)

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const USER = "muhammedcylan";
const NAME = ["Muhammed", "Ceylan"];
const TAGLINE = ["I build web & mobile products:", "puzzle games, AI tools and dashboards."];
const STACK_LINE = "TypeScript  ·  Angular  ·  Capacitor  ·  AI";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const IGNORED_LANGUAGES = new Set(["CSS", "SCSS", "Sass", "Less", "Shell", "Batchfile",
  "PowerShell", "Makefile", "Dockerfile", "Procfile"]);
const LANGUAGE_WINDOW_DAYS = 365;
const RECENT_REPOS = 3;

const THEMES = {
  day: {
    bg: "#f6f1e7", panel: "#fbf8f1", ink: "#16213b", ink2: "#56607a", grout: "#e4dccb",
    frame: "#c9a227", navy: "#1b2a4a", gold: "#c9a227", goldHi: "#e2bf4a",
    levels: ["#e8e0cf", "#a8dcd3", "#4fb9ae", "#1f7a8c", "#c9a227"],
  },
  night: {
    bg: "#0d1424", panel: "#111a2e", ink: "#eef1f6", ink2: "#9aa6bd", grout: "#1a2540",
    frame: "#b8932a", navy: "#2b3f6b", gold: "#d4ab35", goldHi: "#f0cd5c",
    levels: ["#18223a", "#1d5b62", "#2a8f8a", "#46c2b5", "#d4ab35"],
  },
};
const LANGUAGE_TILES = ["#1f7a8c", "#c9a227", "#2b3f6b", "#4fb9ae", "#a0522d", "#7a8aa8"];

// ---------------- data ----------------
const headers = { "User-Agent": `${USER}-profile`, Accept: "application/vnd.github+json" };
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

async function getJSON(url) {
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json();
}

async function fetchContributions() {
  // The public contributions calendar: one <td> per day, one <tool-tip> per day.
  const res = await fetch(`https://github.com/users/${USER}/contributions`, { headers: { "User-Agent": headers["User-Agent"] } });
  if (!res.ok) throw new Error(`contributions: ${res.status}`);
  const html = await res.text();
  const counts = {};
  for (const m of html.matchAll(/<tool-tip[^>]*for="([^"]+)"[^>]*>([^<]*)<\/tool-tip>/g)) {
    const n = /^(\d[\d,]*) contribution/.exec(m[2].trim());
    counts[m[1]] = n ? Number(n[1].replace(/,/g, "")) : 0;
  }
  const days = [];
  for (const m of html.matchAll(/<td[^>]*ContributionCalendar-day[^>]*>/g)) {
    const tag = m[0];
    const date = /data-date="([^"]+)"/.exec(tag)?.[1];
    const level = Number(/data-level="(\d)"/.exec(tag)?.[1] ?? 0);
    const id = /id="([^"]+)"/.exec(tag)?.[1];
    if (date) days.push({ date, level, count: counts[id] ?? (level ? 1 : 0) });
  }
  days.sort((a, b) => a.date.localeCompare(b.date));
  return days;
}

async function fetchRepos() {
  const repos = await getJSON(`https://api.github.com/users/${USER}/repos?per_page=100&sort=pushed`);
  const own = repos.filter((r) => !r.fork && r.name !== USER);
  const cutoff = Date.now() - LANGUAGE_WINDOW_DAYS * 864e5;
  const active = own.filter((r) => Date.parse(r.pushed_at) >= cutoff);
  const sizes = {};
  for (const r of active.length ? active : own) {
    const langs = await getJSON(r.languages_url);
    for (const [lang, size] of Object.entries(langs)) {
      if (!IGNORED_LANGUAGES.has(lang)) sizes[lang] = (sizes[lang] ?? 0) + size;
    }
  }
  return { recent: own.slice(0, RECENT_REPOS), sizes };
}

// ---------------- helpers ----------------
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const FONT = `font-family="'Segoe UI', 'Helvetica Neue', Helvetica, Arial, sans-serif"`;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function frame(t, w, h) {
  // Panel with a thin gold border and small diamonds in the corners, like a tile frame.
  const d = (x, y) => `<path d="M${x} ${y - 6}L${x + 6} ${y}L${x} ${y + 6}L${x - 6} ${y}Z" fill="${t.gold}"/>`;
  return `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="14" fill="${t.panel}" stroke="${t.grout}" stroke-width="2"/>
  <rect x="10" y="10" width="${w - 20}" height="${h - 20}" rx="8" fill="none" stroke="${t.frame}" stroke-width="1" stroke-opacity=".55"/>
  ${d(10, 10)}${d(w - 10, 10)}${d(10, h - 10)}${d(w - 10, h - 10)}`;
}

// ---------------- hero ----------------
function hero(t, mode) {
  const W = 840, H = 280;
  // An 8-pointed star (two overlapping squares) sampled onto a 13x13 tile grid,
  // the same board feel as an 8x8 block puzzle, just larger.
  const N = 13, S = 13, G = 2, cx = 650, cy = H / 2 - 6;
  const x0 = cx - (N * (S + G) - G) / 2, y0 = cy - (N * (S + G) - G) / 2;
  const R = 4.2, half = (N - 1) / 2;
  let tiles = "";
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const x = i - half, y = j - half;
      const inA = Math.abs(x) <= R && Math.abs(y) <= R;
      const inB = Math.abs(x) + Math.abs(y) <= R * Math.SQRT2;
      let fill, cls = "", op = 1;
      if (Math.abs(x) + Math.abs(y) <= 2) { fill = t.gold; cls = "g"; }
      else if (inA && inB) fill = t.navy;
      else if (inA || inB) fill = t.levels[3];
      else { fill = t.grout; op = Math.max(0.35, 1 - Math.hypot(x, y) / 11); }
      const delay = ((Math.abs(x) + Math.abs(y)) * 0.25).toFixed(2);
      tiles += `<rect class="${cls}" style="animation-delay:${delay}s" x="${x0 + i * (S + G)}" y="${y0 + j * (S + G)}" width="${S}" height="${S}" rx="2.5" fill="${fill}" fill-opacity="${op.toFixed(2)}"/>`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(NAME.join(" "))}">
  <style>
    .g{animation:shine 5s ease-in-out infinite both}
    @keyframes shine{0%,70%,100%{fill:${t.gold}}82%{fill:${t.goldHi}}}
    @media (prefers-reduced-motion: reduce){.g{animation:none}}
  </style>
  ${frame(t, W, H)}
  <text x="52" y="78" ${FONT} font-size="14" letter-spacing="3" fill="${t.levels[3]}" font-weight="600">HELLO, I'M</text>
  <text x="50" y="128" ${FONT} font-size="50" font-weight="700" fill="${t.ink}">${esc(NAME[0])}</text>
  <text x="50" y="178" ${FONT} font-size="50" font-weight="300" fill="${t.ink}">${esc(NAME[1])}</text>
  <rect x="52" y="194" width="56" height="4" rx="2" fill="${t.gold}"/>
  <text x="52" y="224" ${FONT} font-size="15" fill="${t.ink2}">${esc(TAGLINE[0])}</text>
  <text x="52" y="244" ${FONT} font-size="15" fill="${t.ink2}">${esc(TAGLINE[1])}</text>
  <text x="${cx}" y="${H - 26}" ${FONT} font-size="11" letter-spacing="1.5" fill="${t.ink2}" text-anchor="middle">${esc(STACK_LINE)}</text>
  <g>${tiles}</g>
</svg>
`;
}

// ---------------- mosaic ----------------
function mosaic(t, days, sizes) {
  const W = 840, H = 300;
  const S = 11, G = 3, step = S + G;
  const weeks = [];
  for (const d of days) {
    const dow = new Date(d.date + "T00:00:00Z").getUTCDay();
    if (!weeks.length || dow === 0) weeks.push([]);
    weeks[weeks.length - 1][dow] = d;
  }
  const gridW = weeks.length * step - G;
  const x0 = (W - gridW) / 2, y0 = 92;

  // stats
  const total = days.reduce((a, d) => a + d.count, 0);
  let best = 0, run = 0;
  for (const d of days) { run = d.count ? run + 1 : 0; best = Math.max(best, run); }
  const activeDays = days.filter((d) => d.count).length;
  const byDow = Array(7).fill(0);
  for (const d of days) byDow[new Date(d.date + "T00:00:00Z").getUTCDay()] += d.count;
  const busiest = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"][byDow.indexOf(Math.max(...byDow))];

  let cells = "", labels = "", lastMonth = -1;
  weeks.forEach((wk, wi) => {
    const first = wk.find(Boolean);
    const m = first ? new Date(first.date + "T00:00:00Z").getUTCMonth() : -1;
    if (m !== lastMonth && wi < weeks.length - 2) {
      labels += `<text x="${x0 + wi * step}" y="${y0 - 8}" ${FONT} font-size="10" fill="${t.ink2}">${MONTHS[m]}</text>`;
      lastMonth = m;
    }
    for (let di = 0; di < 7; di++) {
      const d = wk[di];
      if (!d) continue;
      const tip = `${d.count} contribution${d.count === 1 ? "" : "s"} on ${d.date}`;
      cells += `<rect class="t" style="animation-delay:${(wi * 0.025).toFixed(3)}s" x="${x0 + wi * step}" y="${y0 + di * step}" width="${S}" height="${S}" rx="2" fill="${t.levels[d.level]}"><title>${tip}</title></rect>`;
    }
  });

  // language strip: 40 tiles shared out by bytes
  const langs = Object.entries(sizes).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const sum = langs.reduce((a, [, v]) => a + v, 0) || 1;
  const STRIP = 40, ls = 16, lg = 3;
  let alloc = langs.map(([n, v]) => ({ n, share: v / sum, k: Math.round((v / sum) * STRIP) }));
  alloc = alloc.filter((a) => a.k > 0);
  let diff = STRIP - alloc.reduce((a, b) => a + b.k, 0);
  if (alloc.length) alloc[0].k += diff;
  const stripW = STRIP * (ls + lg) - lg, sx = (W - stripW) / 2, sy = 214;
  let strip = "", legend = "", idx = 0, lx = sx;
  alloc.forEach((a, li) => {
    const c = LANGUAGE_TILES[li % LANGUAGE_TILES.length];
    for (let q = 0; q < a.k; q++, idx++) strip += `<rect x="${sx + idx * (ls + lg)}" y="${sy}" width="${ls}" height="${ls}" rx="3" fill="${c}"/>`;
    legend += `<rect x="${lx}" y="${sy + 34}" width="9" height="9" rx="2" fill="${c}"/><text x="${lx + 14}" y="${sy + 42}" ${FONT} font-size="11" fill="${t.ink2}">${esc(a.n)} ${Math.round(a.share * 100)}%</text>`;
    lx += 26 + a.n.length * 6.4 + 22;
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${total} contributions in the last year, laid out as mosaic tiles, plus the languages used">
  <style>
    .t{animation:set .6s ease-out both}
    @keyframes set{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}
    @media (prefers-reduced-motion: reduce){.t{animation:none}}
  </style>
  ${frame(t, W, H)}
  <text x="${x0}" y="50" ${FONT} font-size="18" font-weight="700" fill="${t.ink}">A year in tiles</text>
  <text x="${x0}" y="70" ${FONT} font-size="12" fill="${t.ink2}">${total} contributions in the last 12 months · one tile per day</text>
  <text x="${x0 + gridW}" y="50" ${FONT} font-size="12" fill="${t.ink2}" text-anchor="end">longest streak <tspan font-weight="700" fill="${t.ink}">${best} day${best === 1 ? "" : "s"}</tspan>  ·  active days <tspan font-weight="700" fill="${t.ink}">${activeDays}</tspan></text>
  <text x="${x0 + gridW}" y="70" ${FONT} font-size="12" fill="${t.ink2}" text-anchor="end">usually builds on <tspan font-weight="700" fill="${t.ink}">${busiest}</tspan></text>
  ${labels}
  <g>${cells}</g>
  <text x="${sx}" y="${sy - 10}" ${FONT} font-size="11" letter-spacing="1.5" fill="${t.ink2}">LANGUAGES · LAST 12 MONTHS</text>
  <g>${strip}</g>
  ${legend}
</svg>
`;
}

// ---------------- self-playing Mozaik Blok ----------------
// A small bot plays an 8x8 block puzzle. The game is simulated here and baked
// into CSS keyframes, so the SVG plays it on its own. The seed is the date,
// so there is a new game every day.
const SHAPES = [
  [[0, 0]], [[0, 0], [1, 0]], [[0, 0], [0, 1]], [[0, 0], [1, 0], [2, 0]], [[0, 0], [0, 1], [0, 2]],
  [[0, 0], [1, 0], [0, 1], [1, 1]], [[0, 0], [0, 1], [1, 1]], [[1, 0], [0, 1], [1, 1]],
  [[0, 0], [1, 0], [2, 0], [1, 1]], [[0, 0], [0, 1], [0, 2], [1, 2]], [[0, 0], [1, 0], [2, 0], [3, 0]],
  [[0, 0], [0, 1], [0, 2], [0, 3]], [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]],
];

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

function simulate(seed, maxSteps = 44) {
  const N = 8, rand = rng(seed);
  let board = Array.from({ length: N }, () => Array(N).fill(-1));
  const frames = []; // { board (color idx or -1, or -2 for "clearing"), score, lines, next }
  let score = 0, lines = 0, combo = 0;
  const pieces = Array.from({ length: maxSteps + 2 }, () => ({ shape: SHAPES[Math.floor(rand() * SHAPES.length)], color: Math.floor(rand() * 5) }));
  const fits = (b, sh, x, y) => sh.every(([dx, dy]) => x + dx < N && y + dy < N && b[y + dy][x + dx] === -1);
  const full = (b) => {
    const rows = [], cols = [];
    for (let i = 0; i < N; i++) {
      if (b[i].every((c) => c >= 0)) rows.push(i);
      if (b.every((r) => r[i] >= 0)) cols.push(i);
    }
    return { rows, cols };
  };
  const snap = (b, next) => frames.push({ board: b.map((r) => r.slice()), score, lines, next });

  snap(board, 0);
  for (let p = 0; frames.length < maxSteps; p++) {
    const { shape, color } = pieces[p];
    let best = null;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (!fits(board, shape, x, y)) continue;
      const b = board.map((r) => r.slice());
      shape.forEach(([dx, dy]) => (b[y + dy][x + dx] = color));
      const { rows, cols } = full(b);
      let touch = 0;
      shape.forEach(([dx, dy]) => {
        for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx + ax, ny = y + dy + ay;
          if (nx < 0 || ny < 0 || nx >= N || ny >= N || board[ny][nx] >= 0) touch++;
        }
      });
      const value = (rows.length + cols.length) * 100 + touch * 3 + rand();
      if (!best || value > best.value) best = { value, b, rows, cols };
    }
    if (!best) break; // no room: game over, the loop restarts
    board = best.b;
    score += shape.length;
    snap(board, p + 1);
    const cleared = best.rows.length + best.cols.length;
    if (cleared) {
      combo++;
      lines += cleared;
      score += cleared * 10 * combo;
      const flash = board.map((r) => r.slice());
      best.rows.forEach((y) => flash[y].fill(-2));
      best.cols.forEach((x) => flash.forEach((r) => (r[x] = -2)));
      snap(flash, p + 1);
      board = flash.map((r) => r.map((c) => (c === -2 ? -1 : c)));
      snap(board, p + 1);
    } else combo = 0;
  }
  // Tiles sink away so the loop starts again on an empty board.
  snap(board.map((r) => r.map((c) => (c >= 0 ? -3 : c))), 0);
  snap(board.map((r) => r.map(() => -1)), 0);
  return { frames, pieces };
}

function game(t, seed) {
  const W = 840, H = 230;
  const { frames, pieces } = simulate(seed);
  const T = frames.length, STEP = 0.55, DUR = (T * STEP).toFixed(2);
  const colors = [t.navy, t.levels[3], t.gold, "#a0522d", t.levels[2]];
  const empty = t.grout;
  const fillOf = (c) => (c >= 0 ? colors[c] : c === -2 ? t.goldHi : c === -3 ? t.levels[1] : empty);
  const pct = (i) => ((i / T) * 100).toFixed(2);
  const C = 20, G = 3, bx = 58, by = (H - (8 * (C + G) - G)) / 2;
  const mid = frames[Math.floor(T * 0.6)].board;

  let css = "", cells = "";
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    let kf = "", last = null;
    frames.forEach((f, i) => {
      const v = fillOf(f.board[y][x]);
      if (v !== last) { kf += `${pct(i)}%{fill:${v}}`; last = v; }
    });
    kf += `100%{fill:${fillOf(frames[T - 1].board[y][x])}}`;
    const id = `c${y}${x}`;
    css += `@keyframes ${id}{${kf}}.${id}{animation:${id} ${DUR}s step-end infinite}`;
    cells += `<rect class="${id}" x="${bx + x * (C + G)}" y="${by + y * (C + G)}" width="${C}" height="${C}" rx="3.5" fill="${fillOf(mid[y][x])}"/>`;
  }

  // Score, lines and the next piece: one element per value, shown only while it is current.
  const spans = (key) => {
    const out = [];
    frames.forEach((f, i) => {
      if (!out.length || out[out.length - 1].v !== f[key]) out.push({ v: f[key], from: i, to: i + 1 });
      else out[out.length - 1].to = i + 1;
    });
    return out;
  };
  let k = 0;
  const show = (from, to) => {
    const id = `v${k++}`;
    const a = pct(from), b = pct(to);
    css += `@keyframes ${id}{0%{opacity:0}${a}%{opacity:1}${b}%{opacity:0}100%{opacity:0}}.${id}{opacity:0;animation:${id} ${DUR}s step-end infinite}`;
    return id;
  };
  const tx = 300;
  let hud = "";
  for (const s of spans("score")) hud += `<text class="${show(s.from, s.to)}" x="${tx}" y="128" ${FONT} font-size="34" font-weight="700" fill="${t.ink}">${s.v}</text>`;
  for (const s of spans("lines")) hud += `<text class="${show(s.from, s.to)}" x="${tx + 150}" y="128" ${FONT} font-size="34" font-weight="300" fill="${t.ink}">${s.v}</text>`;
  const px = 640, py = 92, PC = 16;
  for (const s of spans("next")) {
    const pc = pieces[s.v];
    if (!pc || s.v === 0 && s.from > 0) continue;
    const g = pc.shape.map(([dx, dy]) => `<rect x="${px + dx * (PC + 3)}" y="${py + dy * (PC + 3)}" width="${PC}" height="${PC}" rx="3" fill="${colors[pc.color]}"/>`).join("");
    hud += `<g class="${show(s.from, s.to)}">${g}</g>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="A bot playing Mozaik Blok, an 8x8 block puzzle, on its own. A new game every day.">
  <style>${css}
    @media (prefers-reduced-motion: reduce){rect,g,text{animation:none!important}}
  </style>
  ${frame(t, W, H)}
  <g>${cells}</g>
  <text x="${tx}" y="64" ${FONT} font-size="18" font-weight="700" fill="${t.ink}">Mozaik Blok plays itself</text>
  <text x="${tx}" y="84" ${FONT} font-size="12" fill="${t.ink2}">A small bot plays my block puzzle. Today's game:</text>
  <text x="${tx}" y="150" ${FONT} font-size="11" letter-spacing="1.5" fill="${t.ink2}">SCORE</text>
  <text x="${tx + 150}" y="150" ${FONT} font-size="11" letter-spacing="1.5" fill="${t.ink2}">LINES</text>
  <text x="${px}" y="78" ${FONT} font-size="11" letter-spacing="1.5" fill="${t.ink2}">NEXT</text>
  <text x="${tx}" y="190" ${FONT} font-size="12" fill="${t.ink2}">Fill a row or a column and it clears. Rebuilt every night with a new seed.</text>
  ${hud}
</svg>
`;
}

// ---------------- README table ----------------
function recentTable(recent) {
  const rows = recent.map((r) => `| [${r.name}](${r.html_url}) | ${r.language ?? "-"} | ${r.pushed_at.slice(0, 10)} |`);
  return ["| Project | Language | Last push |", "| --- | --- | --- |", ...rows].join("\n");
}

async function main() {
  const [days, { recent, sizes }] = await Promise.all([fetchContributions(), fetchRepos()]);
  await mkdir(path.join(ROOT, "assets"), { recursive: true });
  const today = new Date().toISOString().slice(0, 10);
  const seed = [...today].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
  for (const mode of ["day", "night"]) {
    await writeFile(path.join(ROOT, `assets/hero-${mode}.svg`), hero(THEMES[mode], mode));
    await writeFile(path.join(ROOT, `assets/mosaic-${mode}.svg`), mosaic(THEMES[mode], days, sizes));
    await writeFile(path.join(ROOT, `assets/game-${mode}.svg`), game(THEMES[mode], seed));
  }
  const readmePath = path.join(ROOT, "README.md");
  const readme = await readFile(readmePath, "utf8");
  const next = readme.replace(/<!-- recent:start -->[\s\S]*?<!-- recent:end -->/,
    `<!-- recent:start -->\n${recentTable(recent)}\n<!-- recent:end -->`);
  if (next !== readme) await writeFile(readmePath, next);
  console.log(`days=${days.length} languages=${Object.keys(sizes).join(",")} recent=${recent.map((r) => r.name).join(",")}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
