import { Chess } from '../lib/chess.js?v=8';
import { Engine } from './engine.js?v=8';
import {
  parseInput, classifyGame, summarize, winPct, evLabel, pvToSan, epd,
  CLASSES, CLASS_ORDER, classIcon,
} from './core.js?v=8';
import { initLearn, showLearn, leaveLearn } from './learn.js?v=8';
import { APP_VERSION } from './version.js?v=8';

const $ = (id) => document.getElementById(id);
const FILES = 'abcdefgh';
const PIECE_IMG = (color, type) => `pieces/${color}${type.toUpperCase()}.svg`;

const S = {
  game: null, evals: [], review: null, summary: null,
  ply: 0, explore: null, flipped: false, showBest: false,
  reviewing: false, token: 0, liveLines: [], liveFen: null,
  selected: null, legal: new Map(), chess: new Chess(), openings: {},
  depth: 16,
};
let live = null, rv = null, liveTimer = null;

// ---------- Penyimpanan (aman di luar ekstensi) ----------
const store = {
  async get(keys) {
    try { return await chrome.storage.local.get(keys); } catch { return {}; }
  },
  async set(obj) { try { await chrome.storage.local.set(obj); } catch {} },
  async remove(keys) { try { await chrome.storage.local.remove(keys); } catch {} },
};

// ---------- Posisi saat ini ----------
function currentFen() {
  if (S.explore) return S.explore.idx === 0 ? S.game.fens[S.explore.base] : S.explore.moves[S.explore.idx - 1].fenAfter;
  return S.game.fens[S.ply];
}
function lastMove() {
  if (S.explore) return S.explore.idx > 0 ? S.explore.moves[S.explore.idx - 1] : (S.explore.base > 0 ? S.game.moves[S.explore.base - 1] : null);
  return S.ply > 0 ? S.game.moves[S.ply - 1] : null;
}
function reviewEvalHere() {
  if (S.explore) return null;
  const e = S.evals[S.ply];
  return e && e.lines[0] ? e.lines[0].ev : null;
}

// ---------- Render papan ----------
function render() {
  const fen = currentFen();
  S.chess = new Chess(fen);
  renderBoard();
  renderArrows();
  renderEvalBar();
  renderPlayers();
  renderMoves();
  renderGraph();
  renderCoach();
  renderOpening();
  $('variationBar').classList.toggle('hidden', !S.explore);
  updateNavButtons();
  scheduleLive();
}

function renderBoard() {
  const el = $('board');
  const b = S.chess.board();
  const lm = lastMove();
  const lmSet = lm ? new Set([lm.from, lm.to]) : new Set();
  const frag = document.createDocumentFragment();
  const showBadge = !S.explore && S.review && S.ply > 0;
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const rank = S.flipped ? r : 7 - r;
      const file = S.flipped ? 7 - f : f;
      const sq = FILES[file] + (rank + 1);
      const d = document.createElement('div');
      d.className = 'sq ' + ((file + rank) % 2 === 0 ? 'dark' : 'light');
      d.dataset.sq = sq;
      if (lmSet.has(sq)) d.classList.add('hl');
      if (S.selected === sq) d.classList.add('sel');
      if (f === 0) { const c = document.createElement('span'); c.className = 'coord rank'; c.textContent = rank + 1; d.appendChild(c); }
      if (r === 7) { const c = document.createElement('span'); c.className = 'coord file'; c.textContent = FILES[file]; d.appendChild(c); }
      const p = b[7 - rank][file];
      if (p) {
        const img = document.createElement('img');
        img.className = 'piece'; img.src = PIECE_IMG(p.color, p.type); img.alt = ''; img.draggable = false;
        d.appendChild(img);
      }
      const mv = S.legal.get(sq);
      if (mv) { const dot = document.createElement('div'); dot.className = 'dot' + (p ? ' cap' : ''); d.appendChild(dot); }
      if (showBadge && lm && sq === lm.to) {
        const rv0 = S.review.moves[S.ply - 1];
        const cl = CLASSES[rv0.cls];
        const bd = document.createElement('div');
        bd.className = 'badge'; bd.innerHTML = classIcon(rv0.cls, 40); bd.title = cl.label;
        d.appendChild(bd);
      }
      frag.appendChild(d);
    }
  }
  el.replaceChildren(frag);
}

function sqCenter(sq) {
  const file = FILES.indexOf(sq[0]);
  const rank = parseInt(sq[1], 10) - 1;
  const x = (S.flipped ? 7 - file : file) + 0.5;
  const y = (S.flipped ? rank : 7 - rank) + 0.5;
  return [x * 100, y * 100];
}

function arrowSvg(uci, color, opacity) {
  const [x1, y1] = sqCenter(uci.slice(0, 2));
  const [x2, y2] = sqCenter(uci.slice(2, 4));
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len;
  const head = 34, w = 14;
  const bx = x2 - ux * head, by = y2 - uy * head;
  const sx = x1 + ux * 18, sy = y1 + uy * 18;
  const px = -uy, py = ux;
  return `<g opacity="${opacity}" fill="${color}" stroke="${color}">
    <line x1="${sx}" y1="${sy}" x2="${bx}" y2="${by}" stroke-width="${w}" stroke-linecap="butt"/>
    <polygon stroke="none" points="${x2},${y2} ${bx + px * 26},${by + py * 26} ${bx - px * 26},${by - py * 26}"/></g>`;
}

function renderArrows() {
  let html = '';
  const cur = !S.explore && S.review && S.ply > 0 ? S.review.moves[S.ply - 1] : null;
  if (S.showBest && cur && cur.bestUci) html = arrowSvg(cur.bestUci, '#81b64c', 0.9);
  else if ($('engineToggle').checked && S.liveLines[0] && S.liveFen === currentFen() && S.liveLines[0].pv[0]) {
    html = arrowSvg(S.liveLines[0].pv[0], '#81b64c', 0.65);
  }
  $('arrows').innerHTML = html;
}

// ---------- Bar evaluasi ----------
function renderEvalBar() {
  let ev = reviewEvalHere();
  if (!ev && S.liveFen === currentFen() && S.liveLines[0]) ev = S.liveLines[0].ev;
  if (!ev && !S.explore && S.ply === 0 && S.game.moves.length === 0) ev = { cp: 0 };
  const bar = $('evalbar');
  bar.classList.toggle('flipped', S.flipped);
  const txt = $('evalTxt');
  if (!ev) { $('evalWhite').style.height = '50%'; txt.textContent = ''; return; }
  const w = winPct(ev);
  $('evalWhite').style.height = w + '%';
  txt.textContent = evLabel(ev).replace('+', '');
  txt.className = 'eval-txt ' + (w >= 50 ? 'on-white' : 'on-black');
}

// ---------- Pemain ----------
function renderPlayers() {
  const h = S.game.headers || {};
  const mk = (c) => {
    const name = (c === 'w' ? h.White : h.Black) || (c === 'w' ? 'Putih' : 'Hitam');
    const elo = c === 'w' ? h.WhiteElo : h.BlackElo;
    const acc = S.summary && S.summary[c].acc != null ? `<span class="pacc" title="Akurasi (perkiraan)">${S.summary[c].acc.toFixed(1)}</span>` : '';
    return `<span class="chip ${c}"></span><span class="pname">${esc(name)}</span>${elo && elo !== '?' ? `<span class="pelo">(${esc(elo)})</span>` : ''}${acc}`;
  };
  $('playerTop').innerHTML = mk(S.flipped ? 'w' : 'b');
  $('playerBottom').innerHTML = mk(S.flipped ? 'b' : 'w');
}
function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

// ---------- Pembukaan ----------
function renderOpening() {
  const el = $('openingName');
  const upto = S.explore ? S.explore.base : S.ply;
  for (let j = upto; j >= 1; j--) {
    const o = S.openings[epd(S.game.fens[j])];
    if (o) { el.textContent = `${o[0]} · ${o[1]}`; return; }
  }
  const h = S.game.headers || {};
  el.textContent = upto === 0 && h.Event ? h.Event : 'Belum ada pembukaan yang dikenali';
}

// ---------- Daftar langkah ----------
function badgeHtml(i) {
  if (!S.review) return '';
  const k = S.review.moves[i].cls;
  return `<span class="mb" title="${CLASSES[k].label}">${classIcon(k, 18)}</span>`;
}
function renderMoves() {
  const g = S.game;
  const box = $('moves');
  if (!g.moves.length) { box.innerHTML = '<div class="engine-empty" style="padding:10px 14px">Mainkan langkah di papan untuk menjelajah posisi ini.</div>'; renderVariation(box); return; }
  let html = '';
  for (let i = 0; i < g.moves.length; i += 2) {
    const cell = (k) => {
      if (k >= g.moves.length) return '<span></span>';
      const cur = !S.explore && S.ply === k + 1 ? ' cur' : '';
      return `<span class="mv${cur}" data-ply="${k + 1}">${badgeHtml(k)}${esc(g.moves[k].san)}</span>`;
    };
    html += `<div class="mrow"><span class="num">${i / 2 + 1}.</span>${cell(i)}${cell(i + 1)}</div>`;
  }
  box.innerHTML = html;
  renderVariation(box);
  // Gulir hanya di dalam daftar langkah. scrollIntoView() ikut menggulir seluruh halaman
  // (papan terdorong keluar layar di HP), jadi dihitung manual.
  const cur = box.querySelector('.cur');
  if (cur) {
    const cr = cur.getBoundingClientRect(), br = box.getBoundingClientRect();
    if (cr.top < br.top) box.scrollTop -= br.top - cr.top;
    else if (cr.bottom > br.bottom) box.scrollTop += cr.bottom - br.bottom;
  }
}
function renderVariation(box) {
  if (!S.explore) return;
  const ex = S.explore;
  const baseFen = S.game.fens[ex.base];
  const startNum = parseInt(baseFen.split(' ')[5] || '1', 10);
  let white = baseFen.split(' ')[1] === 'w', num = startNum, out = '';
  ex.moves.forEach((m, k) => {
    const prefix = white ? `${num}. ` : (k === 0 ? `${num}... ` : '');
    out += `<span class="mv var${ex.idx === k + 1 ? ' cur' : ''}" data-var="${k + 1}">${prefix}${esc(m.san)}</span>`;
    if (!white) num++;
    white = !white;
  });
  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:flex;flex-wrap:wrap;padding:6px 10px;border-top:1px solid var(--line)';
  wrap.innerHTML = out;
  box.appendChild(wrap);
}

// ---------- Grafik evaluasi ----------
function renderGraph() {
  const svg = $('graph');
  const n = S.game.fens.length - 1;
  if (n < 1) { svg.innerHTML = ''; return; }
  const W = 400, H = 64;
  const x = (i) => (i / n) * W;
  const y = (i) => { const e = S.evals[i]; return H - (winPct(e.lines[0].ev) / 100) * H; };
  let pts = '';
  let last = -1;
  for (let i = 0; i <= n; i++) { if (!S.evals[i] || !S.evals[i].lines[0]) break; pts += `${x(i).toFixed(1)},${y(i).toFixed(1)} `; last = i; }
  let html = `<line x1="0" y1="${H / 2}" x2="${W}" y2="${H / 2}" stroke="#55524d" stroke-width="1" vector-effect="non-scaling-stroke"/>`;
  if (last >= 1) html = `<polygon points="0,${H} ${pts} ${x(last).toFixed(1)},${H}" fill="#e9e8e5"/>` + html;
  const ci = S.explore ? S.explore.base : S.ply;
  html += `<line x1="${x(ci)}" y1="0" x2="${x(ci)}" y2="${H}" stroke="#81b64c" stroke-width="2" vector-effect="non-scaling-stroke"/>`;
  svg.innerHTML = html;
}

// ---------- Kartu pelatih ----------
function renderCoach() {
  const el = $('coach');
  if (S.explore || !S.review || S.ply === 0) { el.classList.add('hidden'); return; }
  const r = S.review.moves[S.ply - 1];
  const m = S.game.moves[S.ply - 1];
  const cl = CLASSES[r.cls];
  const num = Math.floor((S.ply - 1) / 2) + 1;
  const label = `${num}${m.color === 'w' ? '.' : '...'} ${m.san}`;
  const bad = ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(r.cls);
  let extra = '';
  if (bad && r.bestSan) {
    extra = `<div class="cbest">Langkah terbaik: <b>${esc(r.bestSan)}</b></div>
      <div class="cbtns"><button class="btn" id="cShow">${S.showBest ? 'Sembunyikan panah' : 'Tunjukkan panah'}</button><button class="btn" id="cRetry">Coba lagi</button></div>`;
  } else if (r.cls === 'book') {
    const o = S.review.openingAt[S.ply];
    extra = o ? `<div class="cbest">${esc(o[1])}</div>` : '';
  }
  el.style.borderLeftColor = cl.color;
  el.innerHTML = `<div class="ctitle"><span class="cdot">${classIcon(r.cls, 26)}</span><span>${esc(label)} — ${cl.label}</span><span class="muted" style="margin-left:auto">${evLabel(r.evAfter)}</span></div>${extra}`;
  el.classList.remove('hidden');
  const show = $('cShow'), retry = $('cRetry');
  if (show) show.onclick = () => { S.showBest = !S.showBest; renderCoach(); renderArrows(); };
  if (retry) retry.onclick = () => { S.showBest = false; S.explore = null; S.ply = S.ply - 1; S.selected = null; S.legal.clear(); render(); };
}

// ---------- Ringkasan ----------
function renderSummary() {
  const el = $('summary');
  if (!S.summary) { el.classList.add('hidden'); return; }
  const h = S.game.headers || {};
  const nm = (c) => esc((c === 'w' ? h.White : h.Black) || (c === 'w' ? 'Putih' : 'Hitam'));
  let rows = '';
  for (const k of CLASS_ORDER) {
    const a = S.summary.w.counts[k], b = S.summary.b.counts[k];
    const cl = CLASSES[k];
    rows += `<tr><td><span class="sico">${classIcon(k, 18)}</span>${cl.label}</td><td class="${a ? '' : 'zero'}">${a}</td><td class="${b ? '' : 'zero'}">${b}</td></tr>`;
  }
  const f = (x) => (x == null ? '–' : x.toFixed(1));
  el.innerHTML = `<table><thead><tr><th></th><th>${nm('w')}</th><th>${nm('b')}</th></tr></thead><tbody>
    <tr class="acc"><td>Akurasi</td><td>${f(S.summary.w.acc)}</td><td>${f(S.summary.b.acc)}</td></tr>${rows}</tbody></table>
    <p class="note">Klasifikasi dan akurasi dihitung dari Stockfish 19 Lite dan bersifat perkiraan; hasilnya tidak identik dengan Chess.com.</p>`;
  el.classList.remove('hidden');
}

function updateNavButtons() {
  const n = S.game.moves.length;
  const atStart = S.explore ? false : S.ply === 0;
  const atEnd = S.explore ? S.explore.idx >= S.explore.moves.length : S.ply >= n;
  $('bStart').disabled = atStart; $('bPrev').disabled = atStart;
  $('bNext').disabled = atEnd; $('bEnd').disabled = atEnd;
}

// ---------- Navigasi ----------
function resetSel() { S.selected = null; S.legal.clear(); S.showBest = false; }
function prev() {
  resetSel();
  if (S.explore) { if (S.explore.idx > 0) S.explore.idx--; else { const b = S.explore.base; S.explore = null; S.ply = Math.max(0, b - 1); } }
  else if (S.ply > 0) S.ply--;
  render();
}
function next() {
  resetSel();
  if (S.explore) { if (S.explore.idx < S.explore.moves.length) S.explore.idx++; }
  else if (S.ply < S.game.moves.length) S.ply++;
  render();
}
function toStart() { resetSel(); S.explore = null; S.ply = 0; render(); }
function toEnd() { resetSel(); if (S.explore) S.explore.idx = S.explore.moves.length; else S.ply = S.game.moves.length; render(); }
function goPly(p) { resetSel(); S.explore = null; S.ply = Math.max(0, Math.min(S.game.moves.length, p)); render(); }

// ---------- Memainkan langkah ----------
function selectSquare(sq) {
  S.selected = sq;
  S.legal = new Map();
  for (const m of S.chess.moves({ square: sq, verbose: true })) S.legal.set(m.to, m);
}

function tryMove(from, to, promo) {
  const mv = S.legal.get(to);
  if (!mv) return false;
  if (mv.promotion && !promo) { askPromotion(from, to, mv.color); return true; }
  const c = new Chess(currentFen());
  let m;
  try { m = c.move({ from, to, promotion: promo }); } catch { return false; }
  const entry = { san: m.san, uci: from + to + (m.promotion || ''), from, to, color: m.color, piece: m.piece, fenAfter: c.fen() };
  resetSel();
  if (!S.explore) {
    const nxt = S.game.moves[S.ply];
    if (nxt && nxt.uci === entry.uci) S.ply++;
    else S.explore = { base: S.ply, moves: [entry], idx: 1 };
  } else {
    const ex = S.explore;
    const nxt = ex.moves[ex.idx];
    if (nxt && nxt.uci === entry.uci) ex.idx++;
    else { ex.moves = ex.moves.slice(0, ex.idx); ex.moves.push(entry); ex.idx++; }
  }
  render();
  return true;
}

function askPromotion(from, to, color) {
  const box = $('promo');
  box.innerHTML = '';
  for (const t of ['q', 'r', 'b', 'n']) {
    const b = document.createElement('button');
    b.innerHTML = `<img src="${PIECE_IMG(color, t)}" alt="">`;
    b.setAttribute('aria-label', { q: 'Menteri', r: 'Benteng', b: 'Gajah', n: 'Kuda' }[t]);
    b.onclick = () => { box.classList.add('hidden'); tryMove(from, to, t); };
    box.appendChild(b);
  }
  const target = document.querySelector(`.sq[data-sq="${to}"]`).getBoundingClientRect();
  box.style.left = Math.max(8, target.left - 100) + 'px';
  box.style.top = Math.max(8, target.top) + 'px';
  box.classList.remove('hidden');
}

function onBoardDown(e) {
  if (e.button !== 0) return;
  $('promo').classList.add('hidden');
  const sqEl = e.target.closest('.sq');
  if (!sqEl) return;
  const sq = sqEl.dataset.sq;
  if (S.selected && S.legal.has(sq)) { tryMove(S.selected, sq); return; }
  const p = S.chess.get(sq);
  if (p && p.color === S.chess.turn()) {
    // Sentuhan: lepaskan "capture" implisit sebelum papan dibangun ulang, kalau tidak event seret terputus.
    try { e.target.releasePointerCapture(e.pointerId); } catch {}
    selectSquare(sq);
    renderBoard();
    startDrag(e, sq, p);
  } else { resetSel(); renderBoard(); }
}

function startDrag(e, from, p) {
  const sqNow = document.querySelector(`.sq[data-sq="${from}"] .piece`);
  if (sqNow) sqNow.classList.add('dragging');
  const size = $('board').getBoundingClientRect().width / 8;
  const ghost = document.createElement('img');
  ghost.src = PIECE_IMG(p.color, p.type); ghost.className = 'drag-ghost';
  ghost.style.width = ghost.style.height = size + 'px';
  const move = (ev) => { ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px'; };
  move(e);
  document.body.appendChild(ghost);
  const up = (ev) => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', cancel);
    ghost.remove();
    const el = document.elementFromPoint(ev.clientX, ev.clientY);
    const t = el && el.closest && el.closest('.sq');
    if (t && t.dataset.sq !== from && S.legal.has(t.dataset.sq)) { tryMove(from, t.dataset.sq); return; }
    if (t && t.dataset.sq !== from) { resetSel(); }
    renderBoard();
  };
  const cancel = () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', cancel);
    ghost.remove();
    renderBoard();
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', cancel, { once: true });
}

// ---------- Mesin live ----------
function scheduleLive() {
  clearTimeout(liveTimer);
  if (!$('engineToggle').checked || S.reviewing) { renderEngineLines(); return; }
  S.liveLines = []; S.liveFen = null;
  renderEngineLines();
  liveTimer = setTimeout(runLive, 180);
}

async function runLive() {
  if (!live) { live = new Engine(); try { await live.init(); } catch (e) { $('engineInfo').textContent = 'Mesin gagal dimuat'; return; } }
  const fen = currentFen();
  const res = await live.analyze(fen, {
    depth: 18, multipv: 3,
    onInfo: (lines, d) => {
      if (currentFen() !== fen) return;
      S.liveLines = lines; S.liveFen = fen; S.liveDepth = d;
      renderEngineLines(); renderEvalBar(); renderArrows();
    },
  });
  if (!res.cancelled && currentFen() === fen) {
    S.liveLines = res.lines; S.liveFen = fen;
    renderEngineLines(); renderEvalBar(); renderArrows();
  }
}

function renderEngineLines() {
  const box = $('engineLines');
  if (!$('engineToggle').checked) { box.innerHTML = '<div class="engine-empty">Mesin dimatikan.</div>'; return; }
  if (S.reviewing) { box.innerHTML = '<div class="engine-empty">Menunggu ulasan selesai…</div>'; return; }
  const fen = currentFen();
  if (S.liveFen !== fen || !S.liveLines.length) { box.innerHTML = '<div class="engine-empty">Menghitung…</div>'; return; }
  box.innerHTML = S.liveLines.map((l) => {
    const w = winPct(l.ev) >= 50;
    return `<div class="eline"><span class="ev ${w ? 'pw' : 'pb'}">${evLabel(l.ev)}</span><span class="pv">${esc(pvToSan(fen, l.pv, 7).join(' '))}</span></div>`;
  }).join('');
  $('engineInfo').textContent = `Stockfish 19 Lite · kedalaman ${S.liveDepth || ''}`;
}

// ---------- Ulasan ----------
async function runReview() {
  const g = S.game;
  if (!g.moves.length) return;
  const my = ++S.token;
  S.reviewing = true; S.review = null; S.summary = null; S.evals = [];
  $('btnReview').disabled = true;
  if (live) await live.stop();
  clearTimeout(liveTimer);
  $('progressBox').classList.remove('hidden');
  $('summary').classList.add('hidden');
  renderEngineLines(); render();
  if (!rv) { rv = new Engine(); try { await rv.init(); } catch { $('progressTxt').textContent = 'Mesin gagal dimuat.'; S.reviewing = false; return; } }
  const total = g.fens.length;
  for (let i = 0; i < total; i++) {
    if (S.token !== my) return;
    const res = await rv.analyze(g.fens[i], { depth: S.depth, multipv: 2 });
    if (S.token !== my || res.cancelled) return;
    if (!res.lines.length) res.lines = [{ ev: { cp: 0 }, pv: [], depth: 0 }];
    S.evals[i] = res;
    $('progressFill').style.width = ((i + 1) / total * 100) + '%';
    $('progressTxt').textContent = `Menganalisis posisi ${i + 1} dari ${total}`;
    renderGraph(); renderEvalBar();
  }
  S.review = classifyGame(g, S.evals, S.openings);
  S.summary = summarize(g, S.review);
  S.reviewing = false;
  $('progressBox').classList.add('hidden');
  $('btnReview').disabled = false;
  renderSummary();
  render();
}

function cancelReview() {
  S.token++; S.reviewing = false;
  if (rv) rv.stop();
  $('progressBox').classList.add('hidden');
  $('btnReview').disabled = !S.game.moves.length;
  render();
}

// ---------- Muat game ----------
function loadGame(game) {
  S.token++;
  if (rv) rv.stop();
  S.game = game; S.evals = []; S.review = null; S.summary = null;
  S.ply = 0; S.explore = null; S.showBest = false; S.liveLines = []; S.liveFen = null; S.reviewing = false;
  resetSel();
  const h = game.headers || {};
  const flip = false;
  S.flipped = flip;
  $('progressBox').classList.add('hidden');
  $('btnReview').disabled = !game.moves.length;
  renderSummary();
  render();
  if (game.moves.length) runReview();
}

async function importFromUrl(url) {
  const m = url.match(/lichess\.org\/(?:game\/export\/)?([A-Za-z0-9]{8})/);
  if (!m) throw new Error('URL Lichess tidak dikenali. Contoh: https://lichess.org/abcd1234');
  const r = await fetch(`https://lichess.org/game/export/${m[1]}?clocks=false&evals=false&opening=false`, { headers: { Accept: 'application/x-chess-pgn' } });
  if (!r.ok) throw new Error(`Lichess menjawab ${r.status}. Pastikan game-nya publik dan sudah selesai.`);
  return r.text();
}

function setupImportDialog() {
  const dlg = $('importDlg');
  const err = (t) => { $('importErr').textContent = t || ''; $('importErr').classList.toggle('hidden', !t); };
  $('btnImport').onclick = () => { err(''); dlg.showModal(); $('pgnIn').focus(); };
  $('importCancel').onclick = () => dlg.close();
  $('fileIn').onchange = async (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    $('pgnIn').value = await f.text();
    err('');
  };
  $('importForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    err('');
    try {
      let text = $('pgnIn').value.trim();
      const url = $('urlIn').value.trim();
      if (!text && url) { $('importGo').disabled = true; text = await importFromUrl(url); }
      const game = parseInput(text);
      dlg.close();
      loadGame(game);
    } catch (ex) {
      err(ex.message || String(ex));
    } finally { $('importGo').disabled = false; }
  });
}

// ---------- Inisialisasi ----------
async function init() {
  try { S.openings = await (await fetch('lib/openings.json?v=8')).json(); } catch { S.openings = {}; }
  const saved = await store.get(['depth', 'pendingPgn']);
  if (saved.depth) { S.depth = +saved.depth; $('depthSel').value = String(S.depth); }
  S.game = parseInput(new Chess().fen());
  S.game.fenOnly = true;
  setupImportDialog();

  $('board').addEventListener('pointerdown', onBoardDown);
  $('moves').addEventListener('click', (e) => {
    const v = e.target.closest('[data-var]');
    if (v) { resetSel(); S.explore.idx = +v.dataset.var; render(); return; }
    const t = e.target.closest('[data-ply]');
    if (t) goPly(+t.dataset.ply);
  });
  $('graph').addEventListener('click', (e) => {
    const r = $('graph').getBoundingClientRect();
    goPly(Math.round(((e.clientX - r.left) / r.width) * (S.game.fens.length - 1)));
  });
  $('bStart').onclick = toStart; $('bPrev').onclick = prev; $('bNext').onclick = next; $('bEnd').onclick = toEnd;
  $('bFlip').onclick = () => { S.flipped = !S.flipped; render(); };
  $('btnBackMain').onclick = () => { const b = S.explore.base; resetSel(); S.explore = null; S.ply = b; render(); };
  $('btnNew').onclick = () => loadGame(parseInput(new Chess().fen()));
  $('btnReview').onclick = runReview;
  $('btnCancel').onclick = cancelReview;
  $('engineToggle').onchange = () => { if (!$('engineToggle').checked && live) live.stop(); render(); };
  $('depthSel').onchange = async () => { S.depth = +$('depthSel').value; await store.set({ depth: S.depth }); };
  document.addEventListener('keydown', (e) => {
    if (document.body.dataset.view !== 'analysis') return;
    if ($('importDlg').open || /TEXTAREA|INPUT|SELECT/.test(document.activeElement.tagName)) return;
    if (e.key === 'ArrowLeft') { prev(); e.preventDefault(); }
    else if (e.key === 'ArrowRight') { next(); e.preventDefault(); }
    else if (e.key === 'Home') { toStart(); e.preventDefault(); }
    else if (e.key === 'End') { toEnd(); e.preventDefault(); }
    else if (e.key === 'f' || e.key === 'F') { S.flipped = !S.flipped; render(); }
  });
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#promo') && !e.target.closest('#board') && !e.target.closest('#lboard')) $('promo').classList.add('hidden'); });

  const ver = document.getElementById('appVer'); if (ver) ver.textContent = APP_VERSION;
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => reg.update()).catch(() => {});
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController) return; // pemasangan pertama, bukan pembaruan
      const bar = document.createElement('div');
      bar.className = 'updatebar';
      bar.innerHTML = '<span>Versi baru terpasang.</span><button class="btn primary" id="btnReload">Muat ulang</button>';
      document.body.appendChild(bar);
      document.getElementById('btnReload').onclick = () => location.reload();
    });
  }
  // ----- Tab Analisis / Belajar -----
  initLearn({ getAnalysis: () => (S.review && S.game && S.game.moves.length ? { game: S.game, review: S.review, evals: S.evals } : null) });
  const setView = (v) => {
    document.body.dataset.view = v;
    $('analysisView').classList.toggle('hidden', v !== 'analysis');
    $('learnView').classList.toggle('hidden', v !== 'learn');
    $('topActions').classList.toggle('hidden', v !== 'analysis');
    document.querySelectorAll('#viewTabs .tab').forEach((t) => t.classList.toggle('active', t.dataset.view === v));
    $('promo').classList.add('hidden');
    if (v === 'learn') { if (live) live.stop(); showLearn(); } else { leaveLearn(); render(); }
  };
  document.querySelectorAll('#viewTabs .tab').forEach((t) => { t.onclick = () => setView(t.dataset.view); });
  document.body.dataset.view = 'analysis';
  window.__S = S; // untuk pengujian
  render();
  if (saved.pendingPgn) {
    await store.remove('pendingPgn');
    try { loadGame(parseInput(saved.pendingPgn)); } catch (ex) { $('importDlg').showModal(); $('importErr').textContent = ex.message; $('importErr').classList.remove('hidden'); $('pgnIn').value = saved.pendingPgn; }
  }
}
init();
