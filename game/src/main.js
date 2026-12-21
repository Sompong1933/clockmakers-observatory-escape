// THE CLOCKMAKER'S OBSERVATORY — a one-room escape game.
//
// You wake locked in the clockmaker's observatory at midnight. One room, one
// frame: a stopped clock, a star chart with the clue in plain sight, a desk
// drawer on a keypad, a safe on a rotary dial, a gear train missing its
// crank, and a door wearing three locks. Solve them in order, fill your
// inventory, and walk out into the dawn.
//
// Plain static files, no library, no network. Canvas 2D, mouse + keyboard
// (digits type the keypad, arrows turn the dial, H hint, Esc step back,
// R restart, M mute). ?shot=room|keypad|dial|win poses the game for the
// screenshots in ../screenshots — real renders of this same code.

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const W = 1280, H = 480;
const statusEl = document.getElementById('status');
const shot = new URLSearchParams(location.search).get('shot');

// ---------------------------------------------------------------- state
const S = {
  started: false, won: false, muted: false,
  t0: 0, elapsed: 0, moves: 0, hints: 0, hintTier: {},
  inv: [],            // 'brass-key' | 'crank' | 'iron-key' | 'note'
  selected: null,
  drawerOpen: false, safeOpen: false, gearTurned: false,
  locks: [false, false, false],   // padlock, keypad bolt, iron keyhole
  view: 'room',       // room | clock | chart | keypad | dial | telescope | door | desk
  keypadEntry: '', keypadShake: 0, keypadMsg: '',
  dial: 0, dialSeq: [], dialMsg: '',
  msg: '', msgT: 0, hover: null, mouse: { x: -99, y: -99 },
  winT: 0, flash: 0,
};
const KEYPAD_CODE = '1147';        // the stopped clock: 11:47
const DIAL_SEQ = [20, 5, 35];      // moon, star, comet on the chart

function say(text) { S.msg = text; S.msgT = performance.now(); }
function has(item) { return S.inv.includes(item); }
function give(item, label) {
  if (!has(item)) { S.inv.push(item); say('Picked up: ' + label); chime(880); }
}
function locksOpen() { return S.locks.filter(Boolean).length; }

// ---------------------------------------------------------------- audio
let AC = null;
function audio() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { /* silent */ } }
  if (AC && AC.state === 'suspended') AC.resume();
  return AC;
}
function tone(freq, dur = 0.12, type = 'sine', gain = 0.05, when = 0) {
  if (S.muted) return;
  const ac = audio(); if (!ac) return;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.value = freq;
  const t = ac.currentTime + when;
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
}
const click = () => tone(1400, 0.04, 'square', 0.015);
const thunk = () => tone(90, 0.18, 'triangle', 0.09);
const chime = (f = 660) => { tone(f, 0.25, 'sine', 0.05); tone(f * 1.5, 0.3, 'sine', 0.035, 0.07); };
const clunk = () => { tone(160, 0.14, 'square', 0.05); tone(70, 0.22, 'triangle', 0.08, 0.03); };
const fanfare = () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.45, 'triangle', 0.06, i * 0.13));

// ---------------------------------------------------------------- helpers
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function grad(x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}
function text(str, x, y, size = 14, color = '#e8dcc0', align = 'left', font = 'Georgia,serif', weight = '') {
  ctx.font = `${weight} ${size}px ${font}`.trim();
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}
// Deterministic pseudo-random for stars / dust / wood grain (stable frames).
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const STARS = (() => { const r = rng(1147); return Array.from({ length: 260 }, () => [r(), r(), r() * 1.6 + 0.4, r()]); })();
const DUST = (() => { const r = rng(2077); return Array.from({ length: 70 }, () => [r() * W, r() * 360, r() * 1.8 + 0.5, r() * 6.28]); })();

// ---------------------------------------------------------------- the room
function drawRoom(now) {
  // wall
  ctx.fillStyle = grad(0, 38, 0, 356, [[0, '#1d2b3f'], [0.55, '#16222f'], [1, '#101a26']]);
  ctx.fillRect(0, 38, W, 318);
  const r = rng(42);
  ctx.strokeStyle = 'rgba(255,255,255,0.045)'; ctx.lineWidth = 1;
  for (let y = 66; y < 320; y += 28) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  for (let i = 0; i < 90; i++) { const x = r() * W, y = 44 + r() * 270; ctx.fillStyle = `rgba(0,0,0,${0.05 + r() * 0.08})`; ctx.fillRect(x, y, 20 + r() * 50, 3); }
  // wainscot + skirting
  ctx.fillStyle = grad(0, 318, 0, 356, [[0, '#3a2a1c'], [1, '#241a10']]); ctx.fillRect(0, 318, W, 38);
  ctx.fillStyle = '#57402a'; ctx.fillRect(0, 318, W, 4);
  for (let x = 24; x < W; x += 86) { ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.strokeRect(x, 326, 62, 24); }
  // floor
  ctx.fillStyle = grad(0, 356, 0, 408, [[0, '#4a3420'], [1, '#2b1d11']]); ctx.fillRect(0, 356, W, 52);
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  for (let i = 0; i <= 16; i++) { ctx.beginPath(); ctx.moveTo(i * 80 - 40, 408); ctx.lineTo(i * 80 + 30, 356); ctx.stroke(); }
  for (const y of [368, 382, 396]) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  // rug
  ctx.save(); ctx.translate(640, 388); ctx.scale(1, 0.16);
  ctx.fillStyle = '#5e2230'; ctx.beginPath(); ctx.arc(0, 0, 330, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#c9a45c'; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(0, 0, 306, 0, 6.29); ctx.stroke();
  ctx.strokeStyle = '#8a3a4a'; ctx.lineWidth = 16; ctx.beginPath(); ctx.arc(0, 0, 262, 0, 6.29); ctx.stroke();
  ctx.restore();
  drawWindow(now); drawBookshelf(); drawClock(now); drawChart(now);
  drawGears(now); drawDesk(now); drawSafe(now); drawTelescope(now); drawDoor(now);
  // moonlight shaft + dust
  ctx.fillStyle = grad(520, 60, 820, 408, [[0, 'rgba(180,205,255,0.13)'], [1, 'rgba(180,205,255,0)']]);
  ctx.beginPath(); ctx.moveTo(505, 70); ctx.lineTo(655, 70); ctx.lineTo(880, 408); ctx.lineTo(560, 408); ctx.closePath(); ctx.fill();
  for (const [x, y, s, p] of DUST) {
    const dx = Math.sin(now / 2600 + p) * 9, dy = Math.cos(now / 3400 + p) * 6;
    ctx.fillStyle = 'rgba(230,220,190,0.35)'; ctx.beginPath(); ctx.arc(x + dx, 50 + y * 0.92 + dy, s, 0, 6.29); ctx.fill();
  }
  // candle-glow vignette
  const v = ctx.createRadialGradient(640, 215, 240, 640, 215, 860);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = v; ctx.fillRect(0, 38, W, 370);
}

function drawWindow(now) {
  const x = 482, y = 54, w = 182, h = 248;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, y + h); ctx.lineTo(x, y + 78); ctx.quadraticCurveTo(x + w / 2, y - 34, x + w, y + 78);
  ctx.lineTo(x + w, y + h); ctx.closePath(); ctx.clip();
  ctx.fillStyle = grad(0, y, 0, y + h, [[0, '#0a1430'], [0.7, '#16294f'], [1, '#274067']]);
  ctx.fillRect(x, y - 20, w, h + 30);
  for (const [sx, sy, s, tw] of STARS) {
    const a = 0.45 + 0.55 * Math.abs(Math.sin(now / 900 + tw * 9));
    ctx.fillStyle = `rgba(255,246,220,${a})`;
    ctx.beginPath(); ctx.arc(x + sx * w, y + sy * h, s, 0, 6.29); ctx.fill();
  }
  // comet with tail
  const cx = x + 128, cy = y + 62;
  const tail = grad(cx, cy, cx - 86, cy - 44, [[0, 'rgba(190,230,255,0.85)'], [1, 'rgba(190,230,255,0)']]);
  ctx.fillStyle = tail;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx - 92, cy - 52); ctx.lineTo(cx - 70, cy - 18); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#eaf6ff'; ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, 6.29); ctx.fill();
  // moon
  const mg = ctx.createRadialGradient(x + 46, y + 52, 4, x + 46, y + 52, 44);
  mg.addColorStop(0, 'rgba(245,240,210,0.95)'); mg.addColorStop(0.45, 'rgba(245,240,210,0.28)'); mg.addColorStop(1, 'rgba(245,240,210,0)');
  ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(x + 46, y + 52, 44, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#f4ecd2'; ctx.beginPath(); ctx.arc(x + 46, y + 52, 19, 0, 6.29); ctx.fill();
  ctx.fillStyle = 'rgba(180,170,140,0.5)';
  for (const [ox, oy, rr2] of [[-6, -4, 4], [7, 6, 3], [2, -11, 2.4]]) { ctx.beginPath(); ctx.arc(x + 46 + ox, y + 52 + oy, rr2, 0, 6.29); ctx.fill(); }
  // rooftops silhouette
  ctx.fillStyle = '#0a1220';
  ctx.beginPath(); ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + h - 34); ctx.lineTo(x + 34, y + h - 52); ctx.lineTo(x + 66, y + h - 34);
  ctx.lineTo(x + 104, y + h - 58); ctx.lineTo(x + 138, y + h - 38); ctx.lineTo(x + w, y + h - 46);
  ctx.lineTo(x + w, y + h); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,190,90,0.9)';
  for (const [wx, wy] of [[18, -24], [88, -30], [150, -22]]) ctx.fillRect(x + wx, y + h + wy, 5, 7);
  ctx.restore();
  // frame + mullions
  ctx.strokeStyle = '#4a3520'; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x, y + 78);
  ctx.quadraticCurveTo(x + w / 2, y - 34, x + w, y + 78); ctx.lineTo(x + w, y + h); ctx.stroke();
  ctx.lineWidth = 5; ctx.strokeStyle = '#3a2a18';
  ctx.beginPath(); ctx.moveTo(x + w / 2, y + 6); ctx.lineTo(x + w / 2, y + h); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 3, y + 128); ctx.lineTo(x + w - 3, y + 128); ctx.stroke();
  ctx.fillStyle = '#57402a'; ctx.fillRect(x - 8, y + h, w + 16, 9);
}

function drawBookshelf() {
  const x = 34, y = 66, w = 166, h = 290;
  ctx.fillStyle = grad(x, y, x + w, y, [[0, '#33241a'], [0.5, '#46311f'], [1, '#2a1d13']]);
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#5d432b'; ctx.lineWidth = 3; ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);
  const palette = ['#7a2e35', '#274b5e', '#3f5a36', '#8a6a2f', '#4a3260', '#94452a', '#2e5e57', '#6e2434'];
  const r = rng(777);
  for (let shelf = 0; shelf < 4; shelf++) {
    const sy = y + 16 + shelf * 70;
    let bx = x + 12;
    while (bx < x + w - 24) {
      const bw = 9 + r() * 9, bh = 40 + r() * 14;
      if (r() < 0.1) { bx += 12; continue; }
      ctx.fillStyle = palette[(r() * palette.length) | 0];
      ctx.fillRect(bx, sy + 54 - bh, bw, bh);
      ctx.fillStyle = 'rgba(230,200,130,0.75)';
      ctx.fillRect(bx + 1.5, sy + 54 - bh + 6, bw - 3, 2);
      ctx.fillRect(bx + 1.5, sy + 54 - bh + 12, bw - 3, 1.4);
      bx += bw + 2;
    }
    ctx.fillStyle = '#241810'; ctx.fillRect(x + 7, sy + 54, w - 14, 7);
    ctx.fillStyle = '#5d432b'; ctx.fillRect(x + 7, sy + 54, w - 14, 2);
  }
  // hourglass + skull-ish globe on top shelf corner
  ctx.fillStyle = '#c9a45c'; ctx.fillRect(x + w - 34, y + 8, 20, 4); ctx.fillRect(x + w - 34, y + 40, 20, 4);
  ctx.strokeStyle = 'rgba(220,235,255,0.8)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(x + w - 32, y + 12); ctx.lineTo(x + w - 16, y + 40);
  ctx.moveTo(x + w - 16, y + 12); ctx.lineTo(x + w - 32, y + 40); ctx.stroke();
  ctx.fillStyle = '#e8d9a8'; ctx.beginPath(); ctx.moveTo(x + w - 29, y + 38); ctx.lineTo(x + w - 19, y + 38); ctx.lineTo(x + w - 24, y + 28); ctx.closePath(); ctx.fill();
}

function clockFace(cx, cy, rad, now, big = false) {
  ctx.fillStyle = grad(cx - rad, cy - rad, cx + rad, cy + rad, [[0, '#f2e6c8'], [1, '#d9c69c']]);
  ctx.beginPath(); ctx.arc(cx, cy, rad, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#8a6a2f'; ctx.lineWidth = big ? 7 : 4;
  ctx.beginPath(); ctx.arc(cx, cy, rad, 0, 6.29); ctx.stroke();
  ctx.strokeStyle = 'rgba(90,70,40,0.55)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(cx, cy, rad * 0.86, 0, 6.29); ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6, bigTick = i % 3 === 0;
    ctx.strokeStyle = '#3d2f1a'; ctx.lineWidth = bigTick ? 3.4 : 1.8;
    ctx.beginPath();
    ctx.moveTo(cx + Math.sin(a) * rad * 0.78, cy - Math.cos(a) * rad * 0.78);
    ctx.lineTo(cx + Math.sin(a) * rad * 0.9, cy - Math.cos(a) * rad * 0.9);
    ctx.stroke();
    if (big) {
      const n = i === 0 ? 'XII' : ['I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'][i - 1];
      text(n, cx + Math.sin(a) * rad * 0.64, cy - Math.cos(a) * rad * 0.64, rad * 0.17, '#3d2f1a', 'center', 'Georgia,serif', 'bold');
    }
  }
  // stopped at 11:47 — the hour the comet came
  const ha = ((11 + 47 / 60) / 12) * Math.PI * 2, ma = (47 / 60) * Math.PI * 2;
  ctx.strokeStyle = '#241a10'; ctx.lineCap = 'round';
  ctx.lineWidth = big ? 8 : 4.5;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.sin(ha) * rad * 0.52, cy - Math.cos(ha) * rad * 0.52); ctx.stroke();
  ctx.lineWidth = big ? 5.5 : 3.2;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.sin(ma) * rad * 0.78, cy - Math.cos(ma) * rad * 0.78); ctx.stroke();
  ctx.fillStyle = '#8a6a2f'; ctx.beginPath(); ctx.arc(cx, cy, big ? 8 : 4.5, 0, 6.29); ctx.fill();
}

function drawClock(now) {
  const x = 216, y = 60, w = 72, h = 296;
  ctx.fillStyle = grad(x, y, x + w, y, [[0, '#2e2015'], [0.5, '#4a3420'], [1, '#241810']]);
  ctx.fillRect(x, y + 26, w, h - 26);
  ctx.beginPath(); ctx.arc(x + w / 2, y + 30, w / 2 + 4, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#c9a45c';
  for (const fx of [x + 2, x + w / 2, x + w - 2]) { ctx.beginPath(); ctx.arc(fx, y + (fx === x + w / 2 ? -2 : 16), 5, 0, 6.29); ctx.fill(); }
  clockFace(x + w / 2, y + 58, 30, now);
  // glass door + pendulum (still — the clock is stopped)
  ctx.fillStyle = 'rgba(160,190,220,0.10)'; ctx.fillRect(x + 11, y + 104, w - 22, 150);
  ctx.strokeStyle = '#5d432b'; ctx.lineWidth = 3; ctx.strokeRect(x + 11, y + 104, w - 22, 150);
  const px = x + w / 2 + 13;
  ctx.strokeStyle = '#c9a45c'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x + w / 2, y + 108); ctx.lineTo(px, y + 216); ctx.stroke();
  const pg = ctx.createRadialGradient(px - 4, y + 222, 2, px, y + 228, 17);
  pg.addColorStop(0, '#f0d48a'); pg.addColorStop(1, '#9a742f');
  ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(px, y + 228, 16, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#57402a'; ctx.fillRect(x - 4, y + h - 14, w + 8, 14);
}

function drawChart(now) {
  // The star chart — the clue hidden in plain sight.
  const x = 304, y = 72, w = 156, h = 168;
  ctx.fillStyle = '#6e5326'; ctx.fillRect(x - 7, y - 7, w + 14, h + 14);
  ctx.fillStyle = '#c9a45c'; ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
  ctx.fillStyle = grad(x, y, x, y + h, [[0, '#12233f'], [1, '#1b3358']]); ctx.fillRect(x, y, w, h);
  const r = rng(31337);
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = `rgba(255,246,220,${0.35 + r() * 0.6})`;
    ctx.beginPath(); ctx.arc(x + r() * w, y + r() * h, r() * 1.3 + 0.4, 0, 6.29); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(201,164,92,0.5)'; ctx.lineWidth = 1;
  for (const rad of [26, 48, 70]) { ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2 - 8, rad, 0, 6.29); ctx.stroke(); }
  // constellation line
  const pts = [[26, 118], [52, 88], [78, 102], [104, 62], [130, 80]];
  ctx.strokeStyle = 'rgba(180,220,255,0.75)'; ctx.lineWidth = 1.6; ctx.beginPath();
  pts.forEach(([px, py], i) => i ? ctx.lineTo(x + px, y + py) : ctx.moveTo(x + px, y + py));
  ctx.stroke();
  for (const [px, py] of pts) {
    ctx.fillStyle = '#fff3cf'; ctx.beginPath(); ctx.arc(x + px, y + py, 3, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(255,243,207,0.6)';
    ctx.beginPath(); ctx.moveTo(x + px - 7, y + py); ctx.lineTo(x + px + 7, y + py);
    ctx.moveTo(x + px, y + py - 7); ctx.lineTo(x + px, y + py + 7); ctx.stroke();
  }
  // three circled emblems along the bottom, numbered — moon 20, star 5, comet 35
  const emblems = [['☾', '20'], ['★', '5'], ['☄', '35']];
  emblems.forEach(([glyph, num], i) => {
    const ex = x + 32 + i * 46, ey = y + h - 26;
    ctx.strokeStyle = '#e0b45c'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(ex, ey, 15, 0, 6.29); ctx.stroke();
    text(glyph, ex, ey - 3, 17, '#ffe9b0', 'center');
    text(num, ex, ey + 11, 10, '#ffe9b0', 'center', 'Georgia,serif', 'bold');
  });
  text('THE COMET’S RETURN', x + w / 2, y + 16, 11.5, '#e8d9a8', 'center', 'Georgia,serif', 'bold');
  // brass plaque under the frame
  ctx.fillStyle = '#8a6a2f'; rr(x + 18, y + h + 12, w - 36, 17, 3); ctx.fill();
  text('“the hour the comet came”', x + w / 2, y + h + 21, 10.5, '#241a10', 'center', 'Georgia,serif', 'italic');
}

function gear(cx, cy, rad, teeth, angle, color, hub = '#2a1d13') {
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(angle);
  ctx.fillStyle = color; ctx.beginPath();
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2, s = Math.PI / teeth;
    ctx.lineTo(Math.cos(a) * rad * 0.86, Math.sin(a) * rad * 0.86);
    ctx.lineTo(Math.cos(a + s * 0.45) * rad, Math.sin(a + s * 0.45) * rad);
    ctx.lineTo(Math.cos(a + s * 1.1) * rad, Math.sin(a + s * 1.1) * rad);
    ctx.lineTo(Math.cos(a + s * 1.55) * rad * 0.86, Math.sin(a + s * 1.55) * rad * 0.86);
  }
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = hub; ctx.beginPath(); ctx.arc(0, 0, rad * 0.34, 0, 6.29); ctx.fill();
  ctx.strokeStyle = color; ctx.lineWidth = rad * 0.13;
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + 0.4;
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * rad * 0.3, Math.sin(a) * rad * 0.3);
    ctx.lineTo(Math.cos(a) * rad * 0.8, Math.sin(a) * rad * 0.8); ctx.stroke();
  }
  ctx.fillStyle = '#c9a45c'; ctx.beginPath(); ctx.arc(0, 0, rad * 0.14, 0, 6.29); ctx.fill();
  ctx.restore();
}

function drawGears(now) {
  const spin = S.gearTurned ? now / 1400 : 0.35;
  ctx.fillStyle = 'rgba(0,0,0,0.28)'; rr(946, 64, 152, 148, 10); ctx.fill();
  ctx.strokeStyle = '#57402a'; ctx.lineWidth = 3; rr(946, 64, 152, 148, 10); ctx.stroke();
  gear(992, 116, 40, 12, spin, '#a87f3d');
  gear(1058, 96, 27, 10, -spin * 1.48 + 0.3, '#7d8a96');
  gear(1052, 162, 33, 11, -spin * 1.2 + 0.15, '#8a5a34');
  // crank socket
  ctx.fillStyle = '#14100c'; ctx.beginPath(); ctx.arc(992, 116, 10, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#e0b45c'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(992, 116, 10, 0, 6.29); ctx.stroke();
  ctx.strokeRect(988, 112, 8, 8);
  if (has('crank') && !S.gearTurned) text('socket waits for a crank', 1022, 200, 11, '#cdbb90', 'center', 'Georgia,serif', 'italic');
  else if (S.gearTurned) text('the train turns…', 1022, 200, 11, '#a8d8a8', 'center', 'Georgia,serif', 'italic');
  else text('a gear train, missing its crank', 1022, 200, 11, '#cdbb90', 'center', 'Georgia,serif', 'italic');
  // revealed niche with the iron key after cranking
  if (S.gearTurned && !has('iron-key')) {
    ctx.fillStyle = '#0d0a07'; rr(972, 218, 100, 34, 6); ctx.fill();
    ctx.strokeStyle = '#c9a45c'; ctx.lineWidth = 2; rr(972, 218, 100, 34, 6); ctx.stroke();
    drawKeyIcon(1022, 235, 1.15, '#d8dee6');
    text('something glints', 1022, 262, 10.5, '#ffe9b0', 'center', 'Georgia,serif', 'italic');
  }
}

function drawKeyIcon(cx, cy, s = 1, color = '#e0b45c') {
  ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s);
  ctx.strokeStyle = color; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(-16, 0, 8, 0, 6.29); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(20, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(13, 8); ctx.moveTo(20, 0); ctx.lineTo(20, 10); ctx.stroke();
  ctx.restore();
}

function drawDesk(now) {
  const x = 700, y = 276, w = 238;
  // orrery on the desk
  const ox = 742, oy = 238;
  ctx.strokeStyle = '#8a6a2f'; ctx.lineWidth = 2;
  for (const rad of [16, 27, 38]) { ctx.beginPath(); ctx.ellipse(ox, oy, rad, rad * 0.36, 0, 0, 6.29); ctx.stroke(); }
  const sun = ctx.createRadialGradient(ox - 3, oy - 4, 1, ox, oy, 11);
  sun.addColorStop(0, '#ffe9a8'); sun.addColorStop(1, '#d9932c');
  ctx.fillStyle = sun; ctx.beginPath(); ctx.arc(ox, oy, 10, 0, 6.29); ctx.fill();
  const planets = [[16, now / 2400, '#7ab5d8', 3.4], [27, now / 3900 + 2, '#d88a5a', 4.4], [38, now / 5600 + 4, '#a8d8a8', 3.8]];
  for (const [rad, a, c, pr] of planets) {
    ctx.fillStyle = c; ctx.beginPath();
    ctx.arc(ox + Math.cos(a) * rad, oy + Math.sin(a) * rad * 0.36, pr, 0, 6.29); ctx.fill();
  }
  ctx.fillStyle = '#3a2a18'; ctx.fillRect(ox - 3, oy + 8, 6, 26);
  ctx.fillStyle = '#57402a'; ctx.beginPath(); ctx.ellipse(ox, oy + 36, 20, 5, 0, 0, 6.29); ctx.fill();
  // lamp with flickering glow
  const flick = 0.9 + Math.sin(now / 90) * 0.05 + Math.sin(now / 37) * 0.05;
  const lg = ctx.createRadialGradient(896, 232, 4, 896, 232, 96 * flick);
  lg.addColorStop(0, 'rgba(255,196,96,0.5)'); lg.addColorStop(1, 'rgba(255,196,96,0)');
  ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(896, 232, 96 * flick, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#2e4a3a';
  ctx.beginPath(); ctx.moveTo(874, 246); ctx.lineTo(918, 246); ctx.lineTo(906, 222); ctx.lineTo(886, 222); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.ellipse(896, 246, 21, 4.5, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#8a6a2f'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(896, 222); ctx.quadraticCurveTo(910, 258, 900, 276); ctx.stroke();
  // papers + inkwell + quill
  ctx.save(); ctx.translate(822, 268); ctx.rotate(-0.06);
  ctx.fillStyle = '#e9dfc4'; ctx.fillRect(-34, -9, 68, 18);
  ctx.strokeStyle = 'rgba(90,70,40,0.6)'; ctx.lineWidth = 1;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-28, -4 + i * 5); ctx.lineTo(24 - i * 7, -4 + i * 5); ctx.stroke(); }
  ctx.restore();
  ctx.fillStyle = '#1c2432'; ctx.fillRect(858, 262, 13, 14);
  ctx.strokeStyle = '#e8e2d2'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(864, 262); ctx.quadraticCurveTo(876, 244, 888, 240); ctx.stroke();
  // desk body
  ctx.fillStyle = grad(x, y, x, y + 80, [[0, '#5d4028'], [1, '#3a2817']]);
  ctx.fillRect(x, y, w, 12);
  ctx.fillStyle = grad(x, y + 12, x + w, y + 12, [[0, '#46311f'], [0.5, '#57402a'], [1, '#33241a']]);
  ctx.fillRect(x + 8, y + 12, w - 16, 68);
  // drawer (keypad lock #1) — slides open
  const slide = S.drawerOpen ? 26 : 0;
  ctx.fillStyle = S.drawerOpen ? '#241810' : '#4e3822';
  rr(x + 22, y + 22 + slide * 0.35, 128, 34, 4); ctx.fill();
  ctx.strokeStyle = '#c9a45c'; ctx.lineWidth = 1.8; rr(x + 22, y + 22 + slide * 0.35, 128, 34, 4); ctx.stroke();
  if (S.drawerOpen && !has('brass-key')) drawKeyIcon(x + 86, y + 39 + slide * 0.35, 0.95, '#f0d48a');
  else if (!S.drawerOpen) {
    // little keypad plate on the drawer
    ctx.fillStyle = '#141a24'; rr(x + 108, y + 27, 34, 24, 3); ctx.fill();
    ctx.strokeStyle = '#7d8a96'; ctx.lineWidth = 1.2; rr(x + 108, y + 27, 34, 24, 3); ctx.stroke();
    ctx.fillStyle = '#9fe8b0';
    for (let r2 = 0; r2 < 3; r2++) for (let c = 0; c < 3; c++) ctx.fillRect(x + 113 + c * 9, y + 31 + r2 * 6.5, 5.5, 4);
    ctx.fillStyle = '#c9a45c'; ctx.beginPath(); ctx.arc(x + 52, y + 39, 6, 0, 6.29); ctx.fill();
    ctx.fillRect(x + 40, y + 37.5, 24, 3);
  } else text('drawer open — empty now', x + 86, y + 48, 11, '#cdbb90', 'center', 'Georgia,serif', 'italic');
  // cupboard door right of drawer
  ctx.strokeStyle = 'rgba(201,164,92,0.55)'; ctx.lineWidth = 1.6;
  ctx.strokeRect(x + 162, y + 22, 58, 50);
  ctx.fillStyle = '#c9a45c'; ctx.beginPath(); ctx.arc(x + 212, y + 47, 3.6, 0, 6.29); ctx.fill();
  // legs
  ctx.fillStyle = '#2a1d13'; ctx.fillRect(x + 12, y + 80, 10, 6); ctx.fillRect(x + w - 22, y + 80, 10, 6);
}

function drawSafe(now) {
  const x = 952, y = 268, w = 104, h = 88;
  ctx.fillStyle = grad(x, y, x + w, y + h, [[0, '#3d4a57'], [0.5, '#2c3742'], [1, '#1d262f']]);
  rr(x, y, w, h, 8); ctx.fill();
  ctx.strokeStyle = '#7d8a96'; ctx.lineWidth = 2.4; rr(x, y, w, h, 8); ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1.4; rr(x + 8, y + 8, w - 16, h - 16, 6); ctx.stroke();
  for (const [rx, ry] of [[14, 14], [w - 14, 14], [14, h - 14], [w - 14, h - 14]]) {
    ctx.fillStyle = '#9fb2c2'; ctx.beginPath(); ctx.arc(x + rx, y + ry, 3.2, 0, 6.29); ctx.fill();
  }
  if (S.safeOpen) {
    ctx.fillStyle = '#0c0f14'; rr(x + 14, y + 14, w - 28, h - 28, 5); ctx.fill();
    if (!has('crank')) {
      // the crank handle resting inside
      ctx.strokeStyle = '#e0b45c'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x + 34, y + 56); ctx.lineTo(x + 58, y + 56); ctx.lineTo(x + 58, y + 34); ctx.lineTo(x + 76, y + 34); ctx.stroke();
      ctx.fillStyle = '#7a4a2a'; rr(x + 70, y + 28, 16, 12, 4); ctx.fill();
      text('a crank handle', x + w / 2, y + h - 12, 10.5, '#ffe9b0', 'center', 'Georgia,serif', 'italic');
    } else text('safe open', x + w / 2, y + h / 2, 12, '#8fa3b5', 'center', 'Georgia,serif', 'italic');
    // swung door edge
    ctx.fillStyle = '#46545f'; ctx.fillRect(x + w - 4, y + 6, 9, h - 12);
  } else {
    // rotary dial
    const cx = x + w / 2, cy = y + h / 2 - 4;
    ctx.fillStyle = '#141a22'; ctx.beginPath(); ctx.arc(cx, cy, 27, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#c9a45c'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(cx, cy, 27, 0, 6.29); ctx.stroke();
    for (let i = 0; i < 40; i += 5) {
      const a = (i / 40) * Math.PI * 2;
      text(String(i), cx + Math.sin(a) * 20, cy - Math.cos(a) * 20, 8.5, '#cdbb90', 'center', 'Georgia,serif', 'bold');
    }
    const da = (S.dial / 40) * Math.PI * 2;
    ctx.strokeStyle = '#ffe9b0'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.sin(da) * 15, cy - Math.cos(da) * 15); ctx.stroke();
    ctx.fillStyle = '#c9a45c'; ctx.beginPath(); ctx.arc(cx, cy, 5, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#e05a4e'; ctx.beginPath();
    ctx.moveTo(cx - 5, cy - 33); ctx.lineTo(cx + 5, cy - 33); ctx.lineTo(cx, cy - 26); ctx.closePath(); ctx.fill();
    text('THE CLOCKMAKER’S SAFE', x + w / 2, y + 11, 8.5, '#9fb2c2', 'center', 'Georgia,serif', 'bold');
  }
}

function drawTelescope(now) {
  ctx.save(); ctx.translate(648, 330);
  ctx.strokeStyle = '#4a3520'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  for (const [lx, ly] of [[-46, 34], [8, 38], [52, 30]]) {
    ctx.beginPath(); ctx.moveTo(0, -38); ctx.lineTo(lx, ly); ctx.stroke();
  }
  ctx.rotate(-0.62);
  const tg = grad(0, -13, 0, 13, [[0, '#e8c476'], [0.45, '#b98c3e'], [1, '#7d5c24']]);
  ctx.fillStyle = tg; rr(-96, -12, 192, 24, 11); ctx.fill();
  ctx.fillStyle = '#8a6a2f'; ctx.fillRect(-70, -13, 10, 26); ctx.fillRect(18, -13, 10, 26); ctx.fillRect(74, -13, 10, 26);
  ctx.fillStyle = '#2c3e57'; ctx.beginPath(); ctx.ellipse(97, 0, 6, 11, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = 'rgba(190,230,255,0.85)'; ctx.beginPath(); ctx.ellipse(97, -3, 3.4, 6, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#5d432b'; rr(-116, -6, 22, 12, 5); ctx.fill();
  ctx.restore();
  // sleeping cat on the rug
  ctx.save(); ctx.translate(336, 386);
  ctx.fillStyle = '#2c2c34'; ctx.beginPath(); ctx.ellipse(0, 0, 34, 13, 0, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.arc(30, -6, 12, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.moveTo(22, -15); ctx.lineTo(25, -24); ctx.lineTo(30, -16); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(32, -16); ctx.lineTo(37, -24); ctx.lineTo(39, -14); ctx.closePath(); ctx.fill();
  const breathe = Math.sin(now / 1100) * 1.6;
  ctx.strokeStyle = '#2c2c34'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-32, 2); ctx.quadraticCurveTo(-52, -4 + breathe, -46, -14 + breathe); ctx.stroke();
  ctx.strokeStyle = 'rgba(230,220,200,0.75)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(33, -7, 4, 0.3, 2.4); ctx.stroke();
  text('z', 48, -22 + Math.sin(now / 700) * 3, 13, 'rgba(205,187,144,0.8)', 'center', 'Georgia,serif', 'italic');
  ctx.restore();
}

function drawDoor(now) {
  const x = 1116, y = 56, w = 138, h = 300;
  const open = S.won ? Math.min(1, (now - S.winT) / 1400) : 0;
  // dawn beyond
  if (open > 0) {
    ctx.fillStyle = grad(x, y, x, y + h, [[0, '#ffe9b8'], [0.55, '#ffb37a'], [1, '#e87a5a']]);
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#fff6d8'; ctx.beginPath(); ctx.arc(x + w / 2, y + h - 66, 30, 0, 6.29); ctx.fill();
    ctx.fillStyle = 'rgba(90,50,60,0.85)';
    ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x, y + h - 40); ctx.lineTo(x + 46, y + h - 66);
    ctx.lineTo(x + 92, y + h - 38); ctx.lineTo(x + w, y + h - 54); ctx.lineTo(x + w, y + h); ctx.closePath(); ctx.fill();
    const spill = grad(x, 356, x - 240, 408, [[0, 'rgba(255,190,110,0.4)'], [1, 'rgba(255,190,110,0)']]);
    ctx.fillStyle = spill;
    ctx.beginPath(); ctx.moveTo(x, 356); ctx.lineTo(x + w, 356); ctx.lineTo(x + w - 60, 408); ctx.lineTo(x - 240, 408); ctx.closePath(); ctx.fill();
  }
  ctx.save();
  ctx.translate(x, y); ctx.transform(1 - open * 0.82, 0, -open * 0.1, 1, 0, open * 6);
  ctx.fillStyle = grad(0, 0, w, 0, [[0, '#4e3822'], [0.5, '#63482c'], [1, '#3a2817']]);
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 2;
  for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(i * w / 4, 0); ctx.lineTo(i * w / 4, h); ctx.stroke(); }
  for (const py of [26, 118, 210]) {
    ctx.strokeStyle = 'rgba(201,164,92,0.4)'; ctx.lineWidth = 2.4; ctx.strokeRect(14, py, w - 28, 72);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1.4; ctx.strokeRect(20, py + 6, w - 40, 60);
  }
  // iron bands + studs
  ctx.fillStyle = '#232a33';
  for (const by of [10, h / 2 - 7, h - 24]) ctx.fillRect(0, by, w, 14);
  ctx.fillStyle = '#9fb2c2';
  for (const by of [17, h / 2, h - 17]) for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(14 + i * 22, by, 3, 0, 6.29); ctx.fill(); }
  // handle ring
  ctx.strokeStyle = '#c9a45c'; ctx.lineWidth = 4.5;
  ctx.beginPath(); ctx.arc(26, h / 2 + 26, 13, 0, 6.29); ctx.stroke();
  ctx.fillStyle = '#8a6a2f'; ctx.beginPath(); ctx.arc(26, h / 2 + 12, 6, 0, 6.29); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#57402a'; ctx.lineWidth = 7; ctx.strokeRect(x - 4, y - 4, w + 8, h + 8);
  if (!S.won) drawDoorLocks(x, y, w, h);
  text(S.won ? 'DAWN — YOU ARE OUT' : `THE DOOR · ${locksOpen()} OF 3 LOCKS OPEN`, x + w / 2, y - 8, 10.5, S.won ? '#ffe9b0' : '#cdbb90', 'center', 'Georgia,serif', 'bold');
}

function lockBadge(cx, cy, open, glyph) {
  ctx.fillStyle = open ? '#2e5a36' : '#3a2028';
  ctx.beginPath(); ctx.arc(cx, cy, 16, 0, 6.29); ctx.fill();
  ctx.strokeStyle = open ? '#8fd89a' : '#e08a7a'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(cx, cy, 16, 0, 6.29); ctx.stroke();
  text(open ? '✓' : glyph, cx, cy + 1, 15, open ? '#c8f2cc' : '#f2c8bc', 'center', 'Georgia,serif', 'bold');
}
function drawDoorLocks(x, y, w, h) {
  // 1 · brass padlock on a chain (left, mid)
  ctx.strokeStyle = '#7d8a96'; ctx.lineWidth = 3.4; ctx.setLineDash([5, 4]);
  ctx.beginPath(); ctx.moveTo(x + 6, y + 128); ctx.quadraticCurveTo(x + 44, y + 148, x + 78, y + 130); ctx.stroke();
  ctx.setLineDash([]);
  const px = x + 44, py = y + 152;
  ctx.strokeStyle = '#c9c2b2'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(px, py - 12, 11, Math.PI, S.locks[0] ? Math.PI * 1.85 : 0); ctx.stroke();
  ctx.fillStyle = grad(px - 16, py - 12, px + 16, py + 20, [[0, '#e8c476'], [1, '#9a742f']]);
  rr(px - 16, py - 12, 32, 32, 6); ctx.fill();
  ctx.fillStyle = '#241a10'; ctx.beginPath(); ctx.arc(px, py + 2, 4.4, 0, 6.29); ctx.fill(); ctx.fillRect(px - 2, py + 2, 4, 9);
  lockBadge(px + 24, py - 16, S.locks[0], '1');
  // 2 · keypad bolt (right, mid) — same code family, entered on the door pad
  const kx = x + w - 40, ky = y + 140;
  ctx.fillStyle = '#141a24'; rr(kx - 19, ky - 26, 38, 52, 5); ctx.fill();
  ctx.strokeStyle = '#7d8a96'; ctx.lineWidth = 1.8; rr(kx - 19, ky - 26, 38, 52, 5); ctx.stroke();
  ctx.fillStyle = S.locks[1] ? '#8fd89a' : '#9fe8b0'; ctx.fillRect(kx - 13, ky - 20, 26, 9);
  ctx.fillStyle = '#3d4a57';
  for (let r2 = 0; r2 < 3; r2++) for (let c = 0; c < 3; c++) { rr(kx - 13 + c * 10, ky - 6 + r2 * 10, 7.5, 7, 1.6); ctx.fill(); }
  if (S.locks[1]) { ctx.fillStyle = '#8fd89a'; ctx.fillRect(kx - 34, ky + 30, 30, 6); }
  else { ctx.fillStyle = '#9fb2c2'; ctx.fillRect(kx - 34, ky + 30, 44, 6); }
  lockBadge(kx + 24, ky - 30, S.locks[1], '2');
  // 3 · iron keyhole plate (low centre)
  const ix = x + w / 2, iy = y + 248;
  ctx.fillStyle = grad(ix - 17, iy - 26, ix + 17, iy + 26, [[0, '#5a6672'], [1, '#2c3742']]);
  rr(ix - 17, iy - 26, 34, 52, 16); ctx.fill();
  ctx.strokeStyle = '#9fb2c2'; ctx.lineWidth = 2; rr(ix - 17, iy - 26, 34, 52, 16); ctx.stroke();
  ctx.fillStyle = '#0c0f14'; ctx.beginPath(); ctx.arc(ix, iy - 6, 7, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.moveTo(ix - 4.5, iy - 2); ctx.lineTo(ix + 4.5, iy - 2); ctx.lineTo(ix + 7, iy + 16); ctx.lineTo(ix - 7, iy + 16); ctx.closePath(); ctx.fill();
  if (S.locks[2]) drawKeyIcon(ix + 6, iy - 6, 0.8, '#d8dee6');
  lockBadge(ix + 28, iy - 28, S.locks[2], '3');
}

// ---------------------------------------------------------------- HUD
const ITEMS = {
  'brass-key': { name: 'Brass key', draw: (x, y) => drawKeyIcon(x, y, 1, '#f0d48a') },
  'crank': { name: 'Crank handle', draw: (x, y) => {
    ctx.strokeStyle = '#e0b45c'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - 20, y + 8); ctx.lineTo(x + 2, y + 8); ctx.lineTo(x + 2, y - 10); ctx.lineTo(x + 18, y - 10); ctx.stroke();
    ctx.fillStyle = '#7a4a2a'; rr(x + 13, y - 16, 15, 12, 4); ctx.fill();
  } },
  'iron-key': { name: 'Iron key', draw: (x, y) => drawKeyIcon(x, y, 1.1, '#d8dee6') },
  'note': { name: 'Note', draw: (x, y) => {
    ctx.fillStyle = '#e9dfc4'; rr(x - 15, y - 17, 30, 34, 2); ctx.fill();
    ctx.strokeStyle = 'rgba(90,70,40,0.7)'; ctx.lineWidth = 1.4;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x - 10, y - 9 + i * 7); ctx.lineTo(x + 10 - (i % 2) * 6, y - 9 + i * 7); ctx.stroke(); }
  } },
};
function fmtTime(sec) { const m = (sec / 60) | 0, s = (sec % 60) | 0; return `${m}:${String(s).padStart(2, '0')}`; }
function objective() {
  if (S.won) return 'You escaped the observatory.';
  if (!S.drawerOpen) return 'Objective: find a way into the desk drawer.';
  if (!has('brass-key')) return 'Objective: take what the drawer held.';
  if (!S.locks[0]) return 'Objective: the brass key fits the door’s padlock (lock 1).';
  if (!S.safeOpen) return 'Objective: the safe dial wants three numbers — moon, star, comet.';
  if (!has('crank')) return 'Objective: take the crank from the safe.';
  if (!S.gearTurned) return 'Objective: fit the crank to the gear train and turn it.';
  if (!has('iron-key')) return 'Objective: take what the gears revealed.';
  if (!S.locks[1]) return 'Objective: the door keypad (lock 2) remembers the comet’s hour.';
  if (!S.locks[2]) return 'Objective: the iron key for the last keyhole (lock 3).';
  return 'Objective: pull the ring and walk into the dawn.';
}
function drawHUD(now) {
  ctx.fillStyle = grad(0, 0, 0, 38, [[0, '#131c2c'], [1, '#0c1320']]); ctx.fillRect(0, 0, W, 38);
  ctx.fillStyle = '#c9a45c'; ctx.fillRect(0, 37, W, 1.6);
  text('☾  THE CLOCKMAKER’S OBSERVATORY', 18, 20, 16.5, '#f0dcae', 'left', 'Georgia,serif', 'bold');
  text(objective(), 640, 20, 13.5, '#cdbb90', 'center', 'Georgia,serif', 'italic');
  const t = S.started ? (S.won ? S.elapsed : (now - S.t0) / 1000) : 0;
  text(`⏱ ${fmtTime(t)}   ·   moves ${S.moves}   ·   hints ${S.hints}`, 1262, 20, 13.5, '#e8dcc0', 'right');
  // inventory bar
  ctx.fillStyle = grad(0, 408, 0, 480, [[0, '#131c2c'], [1, '#0a0f1a']]); ctx.fillRect(0, 408, W, 72);
  ctx.fillStyle = '#c9a45c'; ctx.fillRect(0, 408, W, 1.6);
  text('INVENTORY', 18, 428, 11, '#9fb2c2', 'left', 'Georgia,serif', 'bold');
  text(S.selected ? `selected: ${ITEMS[S.selected].name} — click where it belongs` : 'click a thing in the room · H hint · Esc back · R restart · M mute',
    18, 456, 12.5, '#8fa3b5', 'left', 'Georgia,serif', 'italic');
  for (let i = 0; i < 5; i++) {
    const x = 430 + i * 86, y = 416;
    ctx.fillStyle = 'rgba(255,255,255,0.045)'; rr(x, y, 76, 56, 8); ctx.fill();
    const item = S.inv[i];
    ctx.strokeStyle = item && S.selected === item ? '#ffe9b0' : 'rgba(201,164,92,0.45)';
    ctx.lineWidth = item && S.selected === item ? 2.6 : 1.6; rr(x, y, 76, 56, 8); ctx.stroke();
    if (item) { ITEMS[item].draw(x + 38, y + 24); text(ITEMS[item].name, x + 38, y + 47, 10, '#e8dcc0', 'center'); }
    else text('·', x + 38, y + 29, 16, 'rgba(160,170,190,0.4)', 'center');
  }
  // locks summary right
  text('DOOR LOCKS', 1010, 428, 11, '#9fb2c2', 'left', 'Georgia,serif', 'bold');
  ['Padlock', 'Keypad', 'Iron key'].forEach((label, i) => {
    const x = 1010 + i * 86;
    lockBadge(x + 14, 452, S.locks[i], String(i + 1));
    text(label, x + 36, 453, 11.5, S.locks[i] ? '#a8d8a8' : '#cdbb90', 'left');
  });
  // message line
  if (S.msg && now - S.msgT < 5200) {
    const a = Math.min(1, (5200 - (now - S.msgT)) / 700);
    ctx.font = 'italic 15px Georgia,serif';
    const wdt = ctx.measureText(S.msg).width + 36;
    ctx.fillStyle = `rgba(10,14,24,${0.82 * a})`; rr(640 - wdt / 2, 366, wdt, 32, 16); ctx.fill();
    ctx.strokeStyle = `rgba(201,164,92,${0.7 * a})`; ctx.lineWidth = 1.4; rr(640 - wdt / 2, 366, wdt, 32, 16); ctx.stroke();
    text(S.msg, 640, 383, 15, `rgba(240,220,174,${a})`, 'center', 'Georgia,serif', 'italic');
  }
}

// ---------------------------------------------------------------- close-ups
function panel(w = 560, h = 330) {
  ctx.fillStyle = 'rgba(4,6,12,0.62)'; ctx.fillRect(0, 38, W, 370);
  const x = 640 - w / 2, y = 222 - h / 2;
  ctx.fillStyle = grad(x, y, x, y + h, [[0, '#1b2739'], [1, '#101827']]);
  rr(x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = '#c9a45c'; ctx.lineWidth = 2.4; rr(x, y, w, h, 16); ctx.stroke();
  ctx.strokeStyle = 'rgba(201,164,92,0.35)'; ctx.lineWidth = 1.2; rr(x + 8, y + 8, w - 16, h - 16, 12); ctx.stroke();
  text('✕  step back (Esc)', x + w - 18, y + 24, 12.5, '#9fb2c2', 'right');
  return [x, y, w, h];
}
function drawCloseup(now) {
  if (S.view === 'room') return;
  if (S.view === 'clock') {
    const [x, y] = panel(520, 340);
    text('THE STOPPED CLOCK', 640, y + 34, 19, '#f0dcae', 'center', 'Georgia,serif', 'bold');
    clockFace(640, y + 168, 104, now, true);
    text('The pendulum hangs still. Both hands froze at eleven forty-seven —', 640, y + 300, 14.5, '#e8dcc0', 'center', 'Georgia,serif', 'italic');
    text('the hour the comet came, if the plaque under the chart is to be believed.', 640, y + 322, 14.5, '#e8dcc0', 'center', 'Georgia,serif', 'italic');
  } else if (S.view === 'chart') {
    const [x, y] = panel(600, 344);
    text('THE COMET’S RETURN — STAR CHART', 640, y + 32, 18, '#f0dcae', 'center', 'Georgia,serif', 'bold');
    ctx.save(); ctx.translate(640 - 78, y + 52); ctx.scale(1, 1);
    ctx.restore();
    // big chart redrawn
    const cx0 = 640 - 210, cy0 = y + 56, cw = 420, ch = 196;
    ctx.fillStyle = grad(cx0, cy0, cx0, cy0 + ch, [[0, '#12233f'], [1, '#1b3358']]); ctx.fillRect(cx0, cy0, cw, ch);
    ctx.strokeStyle = '#c9a45c'; ctx.lineWidth = 2; ctx.strokeRect(cx0, cy0, cw, ch);
    const r = rng(999);
    for (let i = 0; i < 160; i++) { ctx.fillStyle = `rgba(255,246,220,${0.3 + r() * 0.65})`; ctx.beginPath(); ctx.arc(cx0 + r() * cw, cy0 + r() * ch, r() * 1.5 + 0.4, 0, 6.29); ctx.fill(); }
    ctx.strokeStyle = 'rgba(201,164,92,0.45)';
    for (const rad of [38, 68, 98]) { ctx.beginPath(); ctx.arc(640, cy0 + 88, rad, 0, 6.29); ctx.stroke(); }
    const pts = [[70, 150], [140, 96], [205, 126], [278, 58], [348, 98]];
    ctx.strokeStyle = 'rgba(180,220,255,0.8)'; ctx.lineWidth = 2; ctx.beginPath();
    pts.forEach(([px, py], i) => i ? ctx.lineTo(cx0 + px, cy0 + py) : ctx.moveTo(cx0 + px, cy0 + py)); ctx.stroke();
    for (const [px, py] of pts) { ctx.fillStyle = '#fff3cf'; ctx.beginPath(); ctx.arc(cx0 + px, cy0 + py, 4, 0, 6.29); ctx.fill(); }
    [['☾', '20', 'moon'], ['★', '5', 'star'], ['☄', '35', 'comet']].forEach(([g, n, label], i) => {
      const ex = 640 - 130 + i * 130, ey = cy0 + ch - 34;
      ctx.strokeStyle = '#e0b45c'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(ex, ey, 24, 0, 6.29); ctx.stroke();
      text(g, ex, ey - 6, 24, '#ffe9b0', 'center');
      text(n, ex, ey + 14, 14, '#ffe9b0', 'center', 'Georgia,serif', 'bold');
      text(label, ex, ey + 42, 12, '#cdbb90', 'center', 'Georgia,serif', 'italic');
    });
    text('Three emblems circled in gold ink, each with its number. A combination, hiding in plain sight.', 640, y + 322, 14.5, '#e8dcc0', 'center', 'Georgia,serif', 'italic');
  } else if (S.view === 'telescope') {
    const [x, y] = panel(600, 344);
    text('THROUGH THE TELESCOPE', 640, y + 32, 18, '#f0dcae', 'center', 'Georgia,serif', 'bold');
    const cx = 640, cy = y + 176, rad = 118;
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, rad, 0, 6.29); ctx.clip();
    ctx.fillStyle = grad(cx, cy - rad, cx, cy + rad, [[0, '#081228'], [1, '#1d3763']]); ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    for (const [sx, sy, s, tw] of STARS) {
      ctx.fillStyle = `rgba(255,246,220,${0.4 + 0.6 * Math.abs(Math.sin(now / 800 + tw * 7))})`;
      ctx.beginPath(); ctx.arc(cx - rad + sx * rad * 2, cy - rad + sy * rad * 2, s * 1.3, 0, 6.29); ctx.fill();
    }
    ctx.fillStyle = '#f4ecd2'; ctx.beginPath(); ctx.arc(cx - 62, cy - 48, 26, 0, 6.29); ctx.fill();
    ctx.fillStyle = 'rgba(180,170,140,0.5)'; ctx.beginPath(); ctx.arc(cx - 70, cy - 54, 6, 0, 6.29); ctx.fill();
    const tail = grad(cx + 58, cy - 30, cx - 30, cy - 96, [[0, 'rgba(190,230,255,0.9)'], [1, 'rgba(190,230,255,0)']]);
    ctx.fillStyle = tail; ctx.beginPath(); ctx.moveTo(cx + 58, cy - 30); ctx.lineTo(cx - 44, cy - 104); ctx.lineTo(cx + 6, cy - 66); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#eaf6ff'; ctx.beginPath(); ctx.arc(cx + 58, cy - 30, 6, 0, 6.29); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#c9a45c'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(cx, cy, rad, 0, 6.29); ctx.stroke();
    text('Moon, star, comet — the same three the chart circles. In that order, perhaps.', 640, y + 322, 14.5, '#e8dcc0', 'center', 'Georgia,serif', 'italic');
  } else if (S.view === 'note') {
    const [x, y] = panel(540, 330);
    ctx.fillStyle = '#e9dfc4'; rr(640 - 210, y + 44, 420, 238, 6); ctx.fill();
    ctx.strokeStyle = '#b39b62'; ctx.lineWidth = 2; rr(640 - 210, y + 44, 420, 238, 6); ctx.stroke();
    text('— the clockmaker’s hand —', 640, y + 76, 15, '#6e5326', 'center', 'Georgia,serif', 'italic');
    const lines = [
      'If you are reading this, the door has',
      'done its work and I am sorry. Three locks,',
      'three small honesties:',
      '',
      'the padlock takes the brass key;',
      'the keypad remembers the comet’s hour;',
      'the iron keyhole wants the iron key,',
      'which the gears keep until they turn.',
      '',
      'The safe dial: moon, star, comet —',
      'as the chart has always said.',
    ];
    lines.forEach((ln, i) => text(ln, 640, y + 108 + i * 17.5, 14.5, '#3d2f1a', 'center', 'Georgia,serif', 'italic'));
  } else if (S.view === 'keypad') drawKeypad(now);
  else if (S.view === 'dial') drawDial(now);
}

const KEYPAD_KEYS = [];
function drawKeypad(now) {
  const door = S.keypadTarget === 'door';
  const [x, y] = panel(460, 348);
  text(door ? 'LOCK 2 — THE DOOR KEYPAD' : 'THE DESK DRAWER KEYPAD', 640, y + 34, 18, '#f0dcae', 'center', 'Georgia,serif', 'bold');
  text(door ? 'Four digits. It remembers the comet’s hour.' : 'Four digits. Something in this room stopped at an hour worth remembering.',
    640, y + 60, 13.5, '#cdbb90', 'center', 'Georgia,serif', 'italic');
  const shake = S.keypadShake > now ? Math.sin(now / 22) * 5 : 0;
  ctx.fillStyle = '#0a1410'; rr(640 - 96 + shake, y + 78, 192, 46, 8); ctx.fill();
  ctx.strokeStyle = '#3f7a4e'; ctx.lineWidth = 2; rr(640 - 96 + shake, y + 78, 192, 46, 8); ctx.stroke();
  const shown = (S.keypadEntry + '····').slice(0, 4).split('').join(' ');
  text(shown, 640 + shake, y + 102, 30, '#9fe8b0', 'center', 'ui-monospace,Menlo,monospace', 'bold');
  KEYPAD_KEYS.length = 0;
  const labels = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '⏎'];
  labels.forEach((lab, i) => {
    const kx = 640 - 108 + (i % 3) * 76, ky = y + 140 + ((i / 3) | 0) * 46;
    const hov = S.mouse.x >= kx && S.mouse.x <= kx + 64 && S.mouse.y >= ky && S.mouse.y <= ky + 38;
    ctx.fillStyle = hov ? '#33465e' : '#223146'; rr(kx, ky, 64, 38, 8); ctx.fill();
    ctx.strokeStyle = hov ? '#ffe9b0' : '#57687c'; ctx.lineWidth = 1.8; rr(kx, ky, 64, 38, 8); ctx.stroke();
    text(lab, kx + 32, ky + 20, 19, '#f0e6cc', 'center', 'Georgia,serif', 'bold');
    KEYPAD_KEYS.push({ x: kx, y: ky, w: 64, h: 38, lab });
  });
  if (S.keypadMsg) text(S.keypadMsg, 640, y + 334, 14, '#e8a08a', 'center', 'Georgia,serif', 'italic');
  else text('type digits on your keyboard, ⏎ to try the code', 640, y + 334, 12.5, '#8fa3b5', 'center', 'Georgia,serif', 'italic');
}

function drawDial(now) {
  const [x, y] = panel(520, 348);
  text('THE SAFE — ROTARY DIAL', 640, y + 34, 18, '#f0dcae', 'center', 'Georgia,serif', 'bold');
  text('Three numbers, in the chart’s order: moon, then star, then comet.', 640, y + 60, 13.5, '#cdbb90', 'center', 'Georgia,serif', 'italic');
  const cx = 640, cy = y + 196, rad = 96;
  ctx.fillStyle = '#141a22'; ctx.beginPath(); ctx.arc(cx, cy, rad, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#c9a45c'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(cx, cy, rad, 0, 6.29); ctx.stroke();
  ctx.strokeStyle = 'rgba(201,164,92,0.4)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(cx, cy, rad - 12, 0, 6.29); ctx.stroke();
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2, major = i % 5 === 0;
    ctx.strokeStyle = major ? '#e8dcc0' : 'rgba(205,187,144,0.5)'; ctx.lineWidth = major ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.sin(a) * (rad - 16), cy - Math.cos(a) * (rad - 16));
    ctx.lineTo(cx + Math.sin(a) * (rad - (major ? 28 : 23)), cy - Math.cos(a) * (rad - (major ? 28 : 23)));
    ctx.stroke();
    if (major) text(String(i), cx + Math.sin(a) * (rad - 44), cy - Math.cos(a) * (rad - 44), 16, '#f0e6cc', 'center', 'Georgia,serif', 'bold');
  }
  const da = (S.dial / 40) * Math.PI * 2;
  ctx.strokeStyle = '#ffe9b0'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.sin(da) * (rad - 34), cy - Math.cos(da) * (rad - 34)); ctx.stroke();
  const hg = ctx.createRadialGradient(cx - 6, cy - 6, 2, cx, cy, 24);
  hg.addColorStop(0, '#f0d48a'); hg.addColorStop(1, '#9a742f');
  ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(cx, cy, 22, 0, 6.29); ctx.fill();
  text(String(S.dial), cx, cy + 1, 17, '#241a10', 'center', 'Georgia,serif', 'bold');
  ctx.fillStyle = '#e05a4e'; ctx.beginPath();
  ctx.moveTo(cx - 9, cy - rad - 14); ctx.lineTo(cx + 9, cy - rad - 14); ctx.lineTo(cx, cy - rad - 1); ctx.closePath(); ctx.fill();
  // sequence pips
  ['☾ moon', '★ star', '☄ comet'].forEach((label, i) => {
    const px = 640 - 150 + i * 150, done = S.dialSeq.length > i;
    ctx.fillStyle = done ? '#2e5a36' : 'rgba(255,255,255,0.06)'; rr(px - 58, y + 298, 116, 28, 14); ctx.fill();
    ctx.strokeStyle = done ? '#8fd89a' : 'rgba(201,164,92,0.5)'; ctx.lineWidth = 1.8; rr(px - 58, y + 298, 116, 28, 14); ctx.stroke();
    text(done ? `${label}  ${S.dialSeq[i]} ✓` : label, px, y + 313, 13.5, done ? '#c8f2cc' : '#cdbb90', 'center');
  });
  text(S.dialMsg || '← → turn the dial · ⏎ set each number · click a number to jump to it',
    640, y + 342 - 4, 12.5, S.dialMsg ? '#e8a08a' : '#8fa3b5', 'center', 'Georgia,serif', 'italic');
}

// ---------------------------------------------------------------- play
const HOTSPOTS = [
  { id: 'books', x: 34, y: 66, w: 166, h: 290, label: 'Bookshelf' },
  { id: 'clock', x: 212, y: 56, w: 80, h: 300, label: 'Stopped clock' },
  { id: 'chart', x: 297, y: 65, w: 170, h: 205, label: 'Star chart' },
  { id: 'window', x: 482, y: 54, w: 182, h: 248, label: 'Arched window' },
  { id: 'telescope', x: 540, y: 196, w: 230, h: 176, label: 'Telescope' },
  { id: 'drawer', x: 716, y: 290, w: 150, h: 62, label: 'Desk drawer · keypad' },
  { id: 'gears', x: 946, y: 64, w: 152, h: 200, label: 'Gear train' },
  { id: 'safe', x: 952, y: 268, w: 104, h: 88, label: 'Safe · rotary dial' },
  { id: 'door', x: 1112, y: 52, w: 146, h: 308, label: 'The door · three locks' },
  { id: 'cat', x: 286, y: 356, w: 110, h: 44, label: 'The cat' },
];
function hotspotAt(x, y) {
  if (S.view !== 'room' || !S.started || S.won) return null;
  // smallest containing hotspot wins (drawer sits inside desk/telescope zones)
  let best = null;
  for (const hs of HOTSPOTS) {
    if (x >= hs.x && x <= hs.x + hs.w && y >= hs.y && y <= hs.y + hs.h) {
      if (!best || hs.w * hs.h < best.w * best.h) best = hs;
    }
  }
  return best;
}
function move() { S.moves++; }
function openView(v) { S.view = v; click(); }

function tryKeypad() {
  move();
  if (S.keypadEntry === KEYPAD_CODE) {
    clunk(); S.keypadMsg = ''; S.keypadEntry = '';
    if (S.keypadTarget === 'door') {
      S.locks[1] = true; S.view = 'room'; chime(740);
      say('Lock 2 slides back. The keypad remembered.');
    } else {
      S.drawerOpen = true; S.view = 'room'; chime(740);
      say('The drawer clicks open — a brass key and a folded note inside.');
    }
  } else {
    S.keypadShake = performance.now() + 420; thunk();
    S.keypadMsg = S.keypadEntry.length < 4 ? 'Four digits first.' : 'A dull buzz. Not that hour.';
    if (S.keypadEntry.length >= 4) S.keypadEntry = '';
  }
}
function setDial() {
  move();
  const want = DIAL_SEQ[S.dialSeq.length];
  if (S.dial === want) {
    S.dialSeq.push(S.dial); S.dialMsg = ''; clunk();
    if (S.dialSeq.length === 3) {
      S.safeOpen = true; S.view = 'room'; chime(820);
      say('Moon, star, comet — the safe door swings open on a crank handle.');
    } else say(`Tumbler ${S.dialSeq.length} falls. ${3 - S.dialSeq.length} to go.`);
  } else {
    thunk(); S.dialSeq = [];
    S.dialMsg = 'The tumblers reset with a clatter. Start again: moon first.';
  }
}
function win() {
  S.won = true; S.winT = performance.now();
  S.elapsed = (S.winT - S.t0) / 1000;
  fanfare(); say('Dawn. You are out.');
  statusEl.textContent = 'won';
}
function grade() {
  const score = Math.max(0, 1000 - S.elapsed * 1.1 - S.moves * 4 - S.hints * 60);
  return score > 820 ? 'S — Clockmaker’s Heir' : score > 640 ? 'A — Dawn Walker'
    : score > 460 ? 'B — Locksmith' : score > 280 ? 'C — Out, Eventually' : 'D — The Cat Helped';
}
const HINTS = [
  () => !S.drawerOpen ? 'The plaque says “the hour the comet came”. The clock stopped at that hour — read its hands, then try the drawer keypad.'
    : !has('brass-key') ? 'Take the brass key (and the note) from the open drawer.'
    : !S.locks[0] ? 'Select the brass key in your inventory, then click the door’s padlock.'
    : !S.safeOpen ? 'The star chart circles moon 20, star 5, comet 35. Set the safe dial to each, pressing ⏎ between.'
    : !has('crank') ? 'Take the crank handle from the open safe.'
    : !S.gearTurned ? 'Select the crank, then click the gear train’s empty socket.'
    : !has('iron-key') ? 'The gears revealed a niche — take the iron key.'
    : !S.locks[1] ? 'The door keypad wants the comet’s hour again: the stopped clock’s time.'
    : !S.locks[2] ? 'Select the iron key, then click the door’s keyhole plate.'
    : 'All three locks are open. Click the door.',
];
function hint() {
  if (!S.started || S.won) return;
  S.hints++; say('Hint: ' + HINTS[0]()); tone(520, 0.16, 'sine', 0.04);
}

function roomClick(hs) {
  if (!hs) return;
  move();
  switch (hs.id) {
    case 'books': say('Astronomy, horology, and one suspiciously hollow copy of “Patience”. Nothing else.'); click(); break;
    case 'cat': say('The cat opens one eye, judges you, and goes back to sleep.'); tone(300, 0.2, 'sine', 0.03); break;
    case 'window': say('Rooftops, a comet, and a long way down. The door is the way out.'); click(); break;
    case 'clock': openView('clock'); break;
    case 'chart': openView('chart'); break;
    case 'telescope': openView('telescope'); break;
    case 'drawer':
      if (!S.drawerOpen) { S.keypadTarget = 'drawer'; S.keypadEntry = ''; S.keypadMsg = ''; openView('keypad'); }
      else if (!has('brass-key')) { give('brass-key', 'Brass key'); give('note', 'Clockmaker’s note'); say('Brass key and a folded note. Click the note in your inventory to read it.'); }
      else say('The drawer holds only dust and a smell of cedar.');
      break;
    case 'safe':
      if (!S.safeOpen) { S.dialMsg = ''; openView('dial'); }
      else if (!has('crank')) give('crank', 'Crank handle');
      else say('The safe is empty but for a velvet lining shaped like a crank.');
      break;
    case 'gears':
      if (S.gearTurned && !has('iron-key')) give('iron-key', 'Iron key');
      else if (!S.gearTurned && S.selected === 'crank') {
        S.gearTurned = true; S.selected = null; clunk(); chime(590);
        say('The crank fits. Gears wake, a panel slides — an iron key glints in the niche.');
      } else if (!S.gearTurned && has('crank')) say('Select the crank in your inventory first, then fit it to the socket.');
      else if (!S.gearTurned) say('A beautiful gear train with an empty square socket. It wants its crank.');
      else say('The gears turn contentedly, keeping observatory time.');
      break;
    case 'door': {
      if (locksOpen() === 3) { win(); break; }
      const mx = S.mouse.x, my = S.mouse.y;
      // padlock zone / keypad zone / keyhole zone by click position
      if (mx < 1190 && my > 180 && my < 250) {
        if (S.locks[0]) say('Lock 1 hangs open.');
        else if (S.selected === 'brass-key') { S.locks[0] = true; S.selected = null; clunk(); chime(700); say('The brass key turns. Lock 1 falls open.'); }
        else if (has('brass-key')) say('Select the brass key in your inventory, then click the padlock.');
        else say('Lock 1: a brass padlock. Its key is somewhere in this room.');
      } else if (mx > 1180 && my > 150 && my < 260) {
        if (S.locks[1]) say('Lock 2’s bolt is already drawn.');
        else { S.keypadTarget = 'door'; S.keypadEntry = ''; S.keypadMsg = ''; openView('keypad'); }
      } else if (my > 270) {
        if (S.locks[2]) say('Lock 3 is open, the iron key still in it.');
        else if (S.selected === 'iron-key') { S.locks[2] = true; S.selected = null; clunk(); chime(780); say('The iron key grinds home. Lock 3 opens.'); }
        else if (has('iron-key')) say('Select the iron key in your inventory, then click the keyhole plate.');
        else say('Lock 3: an iron keyhole plate. The gears keep its key, the note said.');
      } else say(`Three locks: ${locksOpen()} open. Padlock left, keypad right, iron keyhole below — click each.`);
      break;
    }
  }
}

function toGame(e) {
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}
cv.addEventListener('pointermove', (e) => { S.mouse = toGame(e); S.hover = hotspotAt(S.mouse.x, S.mouse.y); });
cv.addEventListener('pointerdown', (e) => {
  cv.focus(); audio();
  const p = toGame(e); S.mouse = p;
  if (!S.started) { S.started = true; S.t0 = performance.now(); statusEl.textContent = 'playing'; say('Locked in. One room, three locks — start with what stopped.'); return; }
  if (S.won) return;
  // inventory slots
  if (p.y >= 416 && p.y <= 472) {
    for (let i = 0; i < 5; i++) {
      const x = 430 + i * 86;
      if (p.x >= x && p.x <= x + 76 && S.inv[i]) {
        const item = S.inv[i];
        if (item === 'note') { openView('note'); return; }
        S.selected = S.selected === item ? null : item; click();
        say(S.selected ? `${ITEMS[item].name} in hand.` : 'Put it away.');
        return;
      }
    }
    return;
  }
  if (S.view === 'keypad') {
    for (const k of KEYPAD_KEYS) {
      if (p.x >= k.x && p.x <= k.x + k.w && p.y >= k.y && p.y <= k.y + k.h) {
        if (k.lab === '⌫') S.keypadEntry = S.keypadEntry.slice(0, -1);
        else if (k.lab === '⏎') tryKeypad();
        else if (S.keypadEntry.length < 4) { S.keypadEntry += k.lab; tone(900 + Number(k.lab) * 40, 0.06, 'square', 0.02); }
        return;
      }
    }
    S.view = 'room'; return;
  }
  if (S.view === 'dial') {
    const cx = 640, cy = 222 - 348 / 2 + 196;
    const dx = p.x - cx, dy = p.y - cy, dist = Math.hypot(dx, dy);
    if (dist > 34 && dist < 110) {
      S.dial = ((Math.round(Math.atan2(dx, -dy) / (Math.PI * 2) * 40) % 40) + 40) % 40;
      click(); return;
    }
    if (dist <= 34) { setDial(); return; }
    S.view = 'room'; return;
  }
  if (S.view !== 'room') { S.view = 'room'; click(); return; }
  roomClick(hotspotAt(p.x, p.y));
});
window.addEventListener('keydown', (e) => {
  const k = e.key;
  if (!S.started && (k === 'Enter' || k === ' ')) { S.started = true; S.t0 = performance.now(); statusEl.textContent = 'playing'; return; }
  if (k === 'm' || k === 'M') { S.muted = !S.muted; say(S.muted ? 'Muted.' : 'Sound on.'); return; }
  if (k === 'r' || k === 'R') { location.reload(); return; }
  if (k === 'h' || k === 'H') { hint(); return; }
  if (k === 'Escape') { S.view = 'room'; S.selected = null; return; }
  if (S.view === 'keypad') {
    if (/^[0-9]$/.test(k) && S.keypadEntry.length < 4) { S.keypadEntry += k; tone(900 + Number(k) * 40, 0.06, 'square', 0.02); }
    else if (k === 'Backspace') S.keypadEntry = S.keypadEntry.slice(0, -1);
    else if (k === 'Enter') tryKeypad();
  } else if (S.view === 'dial') {
    if (k === 'ArrowRight' || k === 'ArrowUp') { S.dial = (S.dial + 1) % 40; click(); }
    else if (k === 'ArrowLeft' || k === 'ArrowDown') { S.dial = (S.dial + 39) % 40; click(); }
    else if (k === 'Enter' || k === ' ') setDial();
  }
});

// ---------------------------------------------------------------- frame
function drawTitle(now) {
  ctx.fillStyle = 'rgba(4,6,12,0.55)'; ctx.fillRect(0, 38, W, 370);
  const x = 340, y = 92, w = 600, h = 262;
  ctx.fillStyle = grad(x, y, x, y + h, [[0, 'rgba(27,39,57,0.96)'], [1, 'rgba(13,20,34,0.96)']]);
  rr(x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = '#c9a45c'; ctx.lineWidth = 2.6; rr(x, y, w, h, 18); ctx.stroke();
  text('☾', 640, y + 42, 30, '#ffe9b0', 'center');
  text('THE CLOCKMAKER’S', 640, y + 82, 34, '#f0dcae', 'center', 'Georgia,serif', 'bold');
  text('OBSERVATORY', 640, y + 120, 44, '#f0dcae', 'center', 'Georgia,serif', 'bold');
  text('an escape room in a single frame', 640, y + 150, 15, '#cdbb90', 'center', 'Georgia,serif', 'italic');
  text('You wake locked in at midnight. A stopped clock, a star chart with', 640, y + 184, 14.5, '#e8dcc0', 'center');
  text('its clue in plain sight, a keypad drawer, a dial safe, a gear train —', 640, y + 205, 14.5, '#e8dcc0', 'center');
  text('and a door wearing three locks. Dawn is the prize.', 640, y + 226, 14.5, '#e8dcc0', 'center');
  const pulse = 0.75 + Math.sin(now / 420) * 0.25;
  text('— click or press Enter to begin —', 640, y + 254 - 14, 15, `rgba(255,233,176,${pulse})`, 'center', 'Georgia,serif', 'bold');
}
function drawWin(now) {
  if (now - S.winT < 1500) return;
  const x = 370, y = 108, w = 540, h = 232;
  ctx.fillStyle = 'rgba(20,16,24,0.88)'; rr(x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = '#e8c476'; ctx.lineWidth = 2.6; rr(x, y, w, h, 18); ctx.stroke();
  text('☀  DAWN — YOU ESCAPED', 640, y + 44, 28, '#ffe9b0', 'center', 'Georgia,serif', 'bold');
  text('The comet fades. The cat, unimpressed, follows you out.', 640, y + 80, 14.5, '#e8dcc0', 'center', 'Georgia,serif', 'italic');
  text(`time ${fmtTime(S.elapsed)}    ·    moves ${S.moves}    ·    hints ${S.hints}`, 640, y + 118, 16, '#f0dcae', 'center');
  text(grade(), 640, y + 152, 22, '#ffe9b0', 'center', 'Georgia,serif', 'bold');
  text('press R to play again', 640, y + 196, 13.5, '#9fb2c2', 'center', 'Georgia,serif', 'italic');
}
function frame(now) {
  ctx.clearRect(0, 0, W, H);
  drawRoom(now);
  // hover outline + label
  if (S.hover && S.view === 'room' && S.started && !S.won) {
    const hs = S.hover;
    ctx.strokeStyle = 'rgba(255,233,176,0.85)'; ctx.lineWidth = 2;
    ctx.setLineDash([7, 5]); rr(hs.x, hs.y, hs.w, hs.h, 8); ctx.stroke(); ctx.setLineDash([]);
    ctx.font = 'bold 12.5px Georgia,serif';
    const wdt = ctx.measureText(hs.label).width + 22;
    const lx = Math.min(Math.max(S.mouse.x - wdt / 2, 8), W - wdt - 8);
    const ly = Math.max(hs.y - 30, 44);
    ctx.fillStyle = 'rgba(10,14,24,0.88)'; rr(lx, ly, wdt, 24, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(201,164,92,0.8)'; ctx.lineWidth = 1.3; rr(lx, ly, wdt, 24, 12); ctx.stroke();
    text(hs.label, lx + wdt / 2, ly + 13, 12.5, '#f0dcae', 'center', 'Georgia,serif', 'bold');
  }
  drawCloseup(now);
  drawHUD(now);
  if (!S.started) drawTitle(now);
  if (S.won) drawWin(now);
  requestAnimationFrame(frame);
}

// Screenshot poses (?shot=…): real states of this same game, posed for the
// entry's screenshots — room with inventory, keypad, dial, dawn escape.
if (shot) {
  S.started = true; S.t0 = performance.now() - 184000; S.moves = 14;
  if (shot === 'room') {
    S.drawerOpen = true; S.inv = ['brass-key', 'note']; S.locks[0] = false;
    S.msg = 'The drawer gave up its brass key. Lock 1 first.'; S.msgT = performance.now();
    statusEl.textContent = 'shot-room';
  } else if (shot === 'keypad') {
    S.keypadTarget = 'drawer'; S.keypadEntry = '114'; S.view = 'keypad';
    S.msg = ''; statusEl.textContent = 'shot-keypad';
  } else if (shot === 'dial') {
    S.drawerOpen = true; S.inv = ['brass-key', 'note']; S.locks[0] = true;
    S.view = 'dial'; S.dial = 5; S.dialSeq = [20];
    statusEl.textContent = 'shot-dial';
  } else if (shot === 'win') {
    S.drawerOpen = true; S.safeOpen = true; S.gearTurned = true;
    S.inv = ['brass-key', 'note', 'crank', 'iron-key'];
    S.locks = [true, true, true]; S.won = true;
    S.winT = performance.now() - 4000; S.elapsed = 284; S.moves = 26; S.hints = 1;
    statusEl.textContent = 'shot-win';
  }
} else {
  statusEl.textContent = 'title';
}
requestAnimationFrame(frame);
