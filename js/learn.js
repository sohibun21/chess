// Tab "Belajar": teka-teki, permainan akhir, dan latihan dari kesalahan sendiri.
import { Chess } from '../lib/chess.js?v=8';
import { Board } from './board.js?v=8';
import { Engine } from './engine.js?v=8';
import { ENDGAMES } from './endgames.js?v=8';
import { CLASSES, classIcon, evLabel, evToCp, moverPct, pvToSan, uciToSan } from './core.js?v=8';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const THEMES = {
  all: 'Semua tema', m1: 'Skakmat dalam 1', m2: 'Skakmat dalam 2', m3: 'Skakmat dalam 3', m4: 'Skakmat 4 langkah atau lebih',
  material: 'Menangkan material', promo: 'Promosi pion', endgame: 'Permainan akhir', taktik: 'Taktik lain',
};
const LEVELS = {
  all: ['Semua level', 0, 9999], pemula: ['Pemula (di bawah 1000)', 0, 999], menengah: ['Menengah (1000-1599)', 1000, 1599],
  mahir: ['Mahir (1600-2099)', 1600, 2099], ahli: ['Ahli (2100 ke atas)', 2100, 9999],
};

const store = {
  get() { try { return JSON.parse(localStorage.getItem('ca_learn') || '{}'); } catch { return {}; } },
  set(v) { try { localStorage.setItem('ca_learn', JSON.stringify(v)); } catch {} },
};

const L = { board: null, engine: null, token: 0, getAnalysis: () => null, puzzles: null, mode: 'hub' };

// ---------- Utilitas tampilan ----------
function strips(top, bottom) {
  $('lTop').innerHTML = top || '';
  $('lBottom').innerHTML = bottom || '';
}
const chip = (c) => `<span class="chip ${c}"></span>`;
function feed(text, kind = 'info') {
  const el = $('lFeed');
  if (el) { el.textContent = text; el.className = 'lfeed ' + kind; }
}
function head(title) {
  return `<div class="lhead"><button class="link" id="lBack">← Menu belajar</button><h2>${esc(title)}</h2></div>`;
}
function resetBoard() {
  L.token++;
  L.board.set({ fen: new Chess().fen(), flipped: false, last: null, badge: null, arrows: [], marks: [], bad: null, interactive: false });
}
async function ensureEngine() {
  if (!L.engine) { L.engine = new Engine(); }
  if (!L.engine.ready) await L.engine.init();
  return L.engine;
}

// ---------- Menu ----------
function showHub() {
  L.mode = 'hub';
  resetBoard();
  strips('', '');
  const st = store.get();
  const solved = Object.keys(st.puzzles || {}).length;
  const egDone = Object.keys(st.eg || {}).length;
  const a = L.getAnalysis();
  $('lSide').innerHTML = `
    <div class="card"><h2 class="hub-title">Belajar</h2><p class="muted" style="margin:6px 0 0">Latih taktik dan teknik. Semua berjalan di perangkat Anda, tanpa akun.</p></div>
    <button class="hub-item" id="hubPuzzle"><img src="pieces/wN.svg" alt=""><span><b>Teka-teki</b><small>Skakmat dan taktik dari puzzle Lichess. Terselesaikan: ${solved}</small></span></button>
    <button class="hub-item" id="hubEndgame"><img src="pieces/wK.svg" alt=""><span><b>Permainan akhir</b><small>Berlatih melawan Stockfish: skakmat dasar, oposisi, Lucena, Philidor. Selesai: ${egDone} dari ${ENDGAMES.length}</small></span></button>
    <button class="hub-item" id="hubMistakes" ${a ? '' : 'disabled'}><img src="pieces/wQ.svg" alt=""><span><b>Pelajari dari kesalahan</b><small>${a ? 'Temukan langkah yang lebih baik di game yang baru Anda analisis.' : 'Analisis sebuah game dulu di tab Analisis.'}</small></span></button>
    <p class="fair">Latihan ini untuk belajar. Jangan dipakai sebagai bantuan saat bermain game rated.</p>`;
  $('hubPuzzle').onclick = showPuzzles;
  $('hubEndgame').onclick = showEndgameList;
  $('hubMistakes').onclick = showMistakes;
}

// =====================================================================
//  TEKA-TEKI
// =====================================================================
const PZ = { cur: null, theme: 'all', level: 'all', streak: 0 };

async function loadPuzzles() {
  if (L.puzzles) return L.puzzles;
  const raw = await (await fetch('data/puzzles.json?v=8')).json();
  L.puzzles = raw.map(([id, fen, moves, rating, theme]) => ({ id, fen, moves: moves.split(' '), rating, theme }));
  return L.puzzles;
}

async function showPuzzles() {
  L.mode = 'puzzle';
  resetBoard();
  const st = store.get();
  $('lSide').innerHTML = `
    <div class="card">${head('Teka-teki')}
      <div class="lfilters">
        <label>Tema<select id="pzTheme">${Object.entries(THEMES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
        <label>Level<select id="pzLevel">${Object.entries(LEVELS).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('')}</select></label>
      </div>
    </div>
    <div class="card"><div id="pzInfo" class="pz-info"></div><div id="lFeed" class="lfeed info">Memuat teka-teki…</div>
      <div class="row-btns">
        <button class="btn" id="pzHint">Petunjuk</button>
        <button class="btn" id="pzSolve">Lihat solusi</button>
        <button class="btn primary" id="pzNext">Teka-teki berikutnya</button>
      </div>
    </div>
    <div class="card muted" id="pzStats"></div>
    <p class="fair">Data: puzzle Lichess (CC0). Tema dihitung otomatis dari solusinya, jadi hanya berupa kategori garis besar. Peringkat adalah peringkat puzzle di Lichess, bukan peringkat Anda.</p>`;
  $('lBack').onclick = showHub;
  $('pzTheme').value = PZ.theme; $('pzLevel').value = PZ.level;
  $('pzTheme').onchange = () => { PZ.theme = $('pzTheme').value; nextPuzzle(); };
  $('pzLevel').onchange = () => { PZ.level = $('pzLevel').value; nextPuzzle(); };
  $('pzNext').onclick = nextPuzzle;
  $('pzHint').onclick = pzHint;
  $('pzSolve').onclick = pzSolution;
  try { await loadPuzzles(); } catch { feed('Gagal memuat data teka-teki.', 'bad'); return; }
  void st;
  nextPuzzle();
}

function pzStats() {
  const st = store.get();
  const solved = Object.keys(st.puzzles || {}).length;
  const el = $('pzStats');
  if (el) el.innerHTML = `Terselesaikan: <b>${solved}</b> dari ${L.puzzles.length} · Beruntun tanpa salah: <b>${PZ.streak}</b>`;
}

function pickPuzzle() {
  const [, lo, hi] = LEVELS[PZ.level];
  const pool = L.puzzles.filter((p) => (PZ.theme === 'all' || p.theme === PZ.theme) && p.rating >= lo && p.rating <= hi);
  if (!pool.length) return null;
  const solved = store.get().puzzles || {};
  const fresh = pool.filter((p) => !solved[p.id] && (!PZ.cur || p.id !== PZ.cur.p.id));
  const list = fresh.length ? fresh : pool.filter((p) => !PZ.cur || p.id !== PZ.cur.p.id);
  return (list.length ? list : pool)[Math.floor(Math.random() * (list.length ? list.length : pool.length))];
}

async function nextPuzzle() {
  const my = ++L.token;
  const p = pickPuzzle();
  if (!p) { feed('Tidak ada teka-teki untuk filter ini. Ubah tema atau level.', 'bad'); L.board.set({ interactive: false }); return; }
  const chess = new Chess(p.fen);
  PZ.cur = { p, chess, step: 1, mistakes: 0, hints: 0, viewed: false, done: false, solver: null };
  $('pzNext').disabled = true; $('pzHint').disabled = true; $('pzSolve').disabled = true;
  pzStats();
  // tampilkan posisi sebelum langkah lawan; hitam di bawah bila yang menjawab hitam
  const solver = chess.turn() === 'w' ? 'b' : 'w'; // sebelum langkah lawan: giliran lawan
  PZ.cur.solver = solver;
  L.board.set({ fen: p.fen, flipped: solver === 'b', last: null, badge: null, arrows: [], marks: [], bad: null, interactive: false });
  strips(`${chip(solver === 'w' ? 'b' : 'w')}<span class="pname">Lawan</span>`, `${chip(solver)}<span class="pname">Anda (${solver === 'w' ? 'Putih' : 'Hitam'})</span>`);
  $('pzInfo').innerHTML = `Peringkat puzzle <b>${p.rating}</b> · ${esc(THEMES[p.theme])}`;
  feed('Lihat langkah lawan…', 'info');
  await sleep(650);
  if (L.token !== my) return;
  const m0 = p.moves[0];
  const mv = chess.move({ from: m0.slice(0, 2), to: m0.slice(2, 4), promotion: m0[4] });
  L.board.set({ fen: chess.fen(), last: { from: mv.from, to: mv.to }, interactive: true });
  feed(`Giliran Anda (${solver === 'w' ? 'Putih' : 'Hitam'}): temukan langkah terbaik.`, 'info');
  $('pzHint').disabled = false; $('pzSolve').disabled = false;
}

function pzMove(from, to, promo) {
  const Z = PZ.cur;
  if (!Z || Z.done) return false;
  const uci = from + to + (promo || '');
  const expected = Z.p.moves[Z.step];
  const trial = new Chess(Z.chess.fen());
  let m;
  try { m = trial.move({ from, to, promotion: promo }); } catch { return false; }
  const ok = uci === expected || trial.isCheckmate();
  if (!ok) {
    Z.mistakes++;
    PZ.streak = 0; pzStats();
    L.board.set({ bad: to, interactive: true });
    setTimeout(() => L.board.set({ bad: null }), 600);
    feed('Bukan langkah itu. Coba lagi.', 'bad');
    return true; // papan sudah diperbarui; langkah ditolak
  }
  Z.chess = trial;
  Z.step++;
  L.board.set({ fen: Z.chess.fen(), last: { from: m.from, to: m.to }, marks: [], arrows: [], interactive: false });
  if (trial.isCheckmate() || Z.step >= Z.p.moves.length) { pzSolved(); return true; }
  feed('Benar! Lawan membalas…', 'ok');
  const my = ++L.token;
  setTimeout(() => {
    if (L.token !== my) return;
    const r = Z.p.moves[Z.step];
    const mv = Z.chess.move({ from: r.slice(0, 2), to: r.slice(2, 4), promotion: r[4] });
    Z.step++;
    L.board.set({ fen: Z.chess.fen(), last: { from: mv.from, to: mv.to }, interactive: true });
    feed('Lanjutkan, temukan langkah berikutnya.', 'info');
  }, 550);
  return true;
}

function pzSolved() {
  const Z = PZ.cur;
  Z.done = true;
  const clean = Z.mistakes === 0 && Z.hints === 0 && !Z.viewed;
  if (!Z.viewed) {
    const st = store.get(); st.puzzles = st.puzzles || {}; st.puzzles[Z.p.id] = 1; store.set(st);
  }
  PZ.streak = clean ? PZ.streak + 1 : 0;
  pzStats();
  $('pzNext').disabled = false; $('pzHint').disabled = true;
  feed(Z.viewed ? 'Solusi ditampilkan. Coba teka-teki berikutnya.' : (clean ? 'Selesai tanpa salah dan tanpa petunjuk. Bagus!' : 'Selesai! Anda menemukan solusinya.'), Z.viewed ? 'info' : 'ok');
  L.board.set({ interactive: false });
}

function pzHint() {
  const Z = PZ.cur;
  if (!Z || Z.done) return;
  const u = Z.p.moves[Z.step];
  Z.hints++;
  if (Z.hints === 1) { L.board.set({ marks: [u.slice(0, 2)] }); feed('Petunjuk: bidak yang disorot adalah bidak yang harus Anda gerakkan.', 'info'); }
  else { L.board.set({ marks: [u.slice(0, 2)], arrows: [{ uci: u }] }); feed(`Petunjuk: langkahnya ${uciToSan(Z.chess.fen(), u)}.`, 'info'); }
}

async function pzSolution() {
  const Z = PZ.cur;
  if (!Z || Z.done) return;
  const my = ++L.token;
  Z.viewed = true;
  $('pzHint').disabled = true; $('pzSolve').disabled = true;
  L.board.set({ interactive: false, marks: [], arrows: [] });
  while (Z.step < Z.p.moves.length) {
    if (L.token !== my) return;
    const u = Z.p.moves[Z.step];
    L.board.set({ arrows: [{ uci: u }] });
    await sleep(700);
    if (L.token !== my) return;
    const mv = Z.chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    Z.step++;
    L.board.set({ fen: Z.chess.fen(), last: { from: mv.from, to: mv.to }, arrows: [] });
    await sleep(450);
  }
  pzSolved();
}

// =====================================================================
//  PERMAINAN AKHIR
// =====================================================================
const EG = { d: null, chess: null, count: 0, over: false, busy: false, warned: false, hinted: false, lastEval: null };
const GOAL_TXT = {
  mate: 'Skakmat lawan sebelum batas langkah. Hati-hati agar tidak pat.',
  promote: 'Promosikan pion Anda dan pertahankan posisi menang.',
  hold: 'Bertahan sampai remis. Jangan sampai posisi menjadi kalah.',
};

function showEndgameList() {
  L.mode = 'endgame';
  resetBoard();
  strips('', '');
  const done = store.get().eg || {};
  const groups = {};
  for (const d of ENDGAMES) (groups[d.group] = groups[d.group] || []).push(d);
  $('lSide').innerHTML = `<div class="card">${head('Permainan akhir')}<p class="muted" style="margin:0">Pilih latihan. Lawan Anda adalah Stockfish dan selalu bermain sekuat mungkin.</p></div>` +
    Object.entries(groups).map(([g, list]) => `<div class="card"><div class="eg-group">${esc(g)}</div>${list.map((d) => `
      <button class="eg-item" data-id="${d.id}"><span class="eg-main"><b>${esc(d.title)}</b><small>${d.level} · ${d.result === 'Menang' ? 'Anda menang' : 'Anda bertahan'}</small></span>
      <span class="tag ${d.result === 'Menang' ? 'win' : 'draw'}">${done[d.id] ? '✓ ' : ''}${d.result}</span></button>`).join('')}</div>`).join('') +
    `<p class="fair">Semua posisi diverifikasi dengan Stockfish: hasil "Menang" dan "Remis" sesuai evaluasi mesin pada posisi awalnya.</p>`;
  $('lBack').onclick = showHub;
  document.querySelectorAll('.eg-item').forEach((b) => { b.onclick = () => startDrill(b.dataset.id); });
}

async function startDrill(id) {
  const d = ENDGAMES.find((x) => x.id === id);
  const my = ++L.token;
  L.mode = 'drill';
  Object.assign(EG, { d, chess: new Chess(d.fen), count: 0, over: false, busy: true, warned: false, hinted: false, lastEval: null });
  strips(`${chip(d.side === 'w' ? 'b' : 'w')}<span class="pname">Stockfish</span>`, `${chip(d.side)}<span class="pname">Anda (${d.side === 'w' ? 'Putih' : 'Hitam'})</span><span class="pacc" id="egCount"></span>`);
  $('lSide').innerHTML = `
    <div class="card">${head(d.title)}
      <div class="eg-goal"><span class="tag ${d.result === 'Menang' ? 'win' : 'draw'}">${d.result}</span> ${esc(GOAL_TXT[d.goal])} <span class="muted">Batas ${d.limit} langkah Anda.</span></div>
      <p style="margin:10px 0 6px">${esc(d.idea)}</p>
      <details class="tips"><summary>Tips</summary><ul>${d.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></details>
    </div>
    <div class="card"><div id="lFeed" class="lfeed info">Menyiapkan…</div><div id="egEval" class="muted" style="margin-top:6px"></div>
      <div class="row-btns"><button class="btn" id="egHint">Petunjuk mesin</button><button class="btn" id="egRestart">Ulangi</button><button class="btn primary" id="egNextDrill" hidden>Latihan berikutnya</button></div></div>
    <div class="card"><div class="muted" style="margin-bottom:6px">Langkah</div><div id="egMoves" class="eg-moves">—</div></div>`;
  $('lBack').onclick = showEndgameList;
  $('egRestart').onclick = () => startDrill(id);
  $('egHint').onclick = egHint;
  const idx = ENDGAMES.findIndex((x) => x.id === id);
  $('egNextDrill').onclick = () => startDrill(ENDGAMES[(idx + 1) % ENDGAMES.length].id);
  L.board.set({ fen: d.fen, flipped: d.side === 'b', last: null, badge: null, arrows: [], marks: [], bad: null, interactive: false });
  egCount();
  try { await ensureEngine(); } catch { feed('Mesin gagal dimuat.', 'bad'); return; }
  if (L.token !== my) return;
  if (EG.chess.turn() !== d.side) { feed('Stockfish melangkah lebih dulu…', 'info'); await egEngineMove(my); if (L.token !== my) return; }
  EG.busy = false;
  if (!EG.over) { feed(`Giliran Anda (${d.side === 'w' ? 'Putih' : 'Hitam'}).`, 'info'); L.board.set({ interactive: true }); }
}

function egCount() { const el = $('egCount'); if (el) el.textContent = `${EG.count} / ${EG.d.limit}`; }
function egMovesRender(sansPlayed) {
  const el = $('egMoves'); if (!el) return;
  const h = EG.chess.history();
  const start = parseInt(EG.d.fen.split(' ')[5] || '1', 10);
  let white = EG.d.fen.split(' ')[1] === 'w', n = start, out = '';
  h.forEach((s, i) => { out += (white ? `${n}. ` : (i === 0 ? `${n}... ` : '')) + s + ' '; if (!white) n++; white = !white; });
  el.textContent = out.trim() || '—';
  void sansPlayed;
}

function terminal(chess) {
  if (chess.isCheckmate()) return { type: 'mate', loser: chess.turn() };
  if (chess.isStalemate()) return { type: 'stalemate' };
  if (chess.isInsufficientMaterial()) return { type: 'insufficient' };
  if (chess.isThreefoldRepetition()) return { type: 'threefold' };
  if (chess.isDraw()) return { type: 'fifty' };
  return null;
}

function egFinish(kind, text) {
  EG.over = true; EG.busy = false;
  L.board.set({ interactive: false, arrows: [], marks: [] });
  feed(text, kind);
  if (kind === 'ok') {
    const st = store.get(); st.eg = st.eg || {}; st.eg[EG.d.id] = 1; store.set(st);
    $('egNextDrill').hidden = false;
  }
}

function egEndCheck(user) {
  const t = terminal(EG.chess);
  if (!t) return false;
  const d = EG.d;
  const drawName = { stalemate: 'pat (stalemate)', insufficient: 'materi tidak cukup', threefold: 'pengulangan tiga kali', fifty: 'aturan 50 langkah' }[t.type];
  if (t.type === 'mate') {
    if (t.loser !== d.side) egFinish('ok', d.goal === 'mate' ? 'Skakmat! Latihan selesai.' : 'Skakmat untuk Anda!');
    else egFinish('bad', 'Anda di-skakmat. Ulangi latihan ini.');
  } else if (d.goal === 'hold') egFinish('ok', `Remis lewat ${drawName}. Anda berhasil bertahan!`);
  else egFinish('bad', `Remis lewat ${drawName}, bukan kemenangan. ${t.type === 'stalemate' ? 'Waspadai pat: pastikan lawan masih punya langkah legal.' : ''}`.trim());
  void user;
  return true;
}

function userEval(res, side) {
  const cp = evToCp(res.lines[0].ev);
  return side === 'w' ? cp : -cp;
}

function egEvalText(cp) {
  const el = $('egEval'); if (!el) return;
  const v = cp >= 9000 ? 'skakmat terlihat' : cp <= -9000 ? 'Anda akan di-skakmat' : (cp / 100 > 0 ? '+' : '') + (cp / 100).toFixed(1);
  el.textContent = `Evaluasi mesin untuk Anda: ${v}`;
}

async function egEngineMove(my) {
  const eng = await ensureEngine();
  const res = await eng.analyze(EG.chess.fen(), { depth: 16, multipv: 1 });
  if (L.token !== my || res.cancelled) return;
  const u = res.lines[0] && res.lines[0].pv[0];
  if (!u) return;
  const mv = EG.chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  L.board.set({ fen: EG.chess.fen(), last: { from: mv.from, to: mv.to } });
  egMovesRender();
  egEndCheck(false);
}

async function egMove(from, to, promo) {
  if (EG.busy || EG.over) return false;
  const my = L.token;
  EG.busy = true;
  let m;
  try { m = EG.chess.move({ from, to, promotion: promo }); } catch { EG.busy = false; return false; }
  EG.count++; egCount();
  L.board.set({ fen: EG.chess.fen(), last: { from: m.from, to: m.to }, interactive: false, arrows: [], marks: [] });
  egMovesRender();
  const d = EG.d;
  if (egEndCheck(true)) return true;
  feed('Stockfish berpikir…', 'info');
  const eng = await ensureEngine();
  const res = await eng.analyze(EG.chess.fen(), { depth: 16, multipv: 1 });
  if (L.token !== my || res.cancelled) return true;
  const cp = userEval(res, d.side);
  EG.lastEval = cp; egEvalText(cp);

  if (d.goal === 'promote' && m.promotion) {
    if (cp >= 300) { egFinish('ok', 'Promosi berhasil dan posisi masih menang. Latihan selesai!'); return true; }
    egFinish('bad', 'Pion berhasil dipromosikan, tetapi posisi menang sudah terlepas sebelumnya. Ulangi dan jaga kemenangan.'); return true;
  }
  if ((d.goal === 'mate' || d.goal === 'promote') && cp <= 80 && !EG.warned) {
    EG.warned = true;
    feed('Hati-hati: evaluasi mesin menunjukkan kemenangan sudah lepas. Ulangi untuk mencoba lagi.', 'bad');
  }
  if (d.goal === 'hold' && cp <= -300) { egFinish('bad', 'Posisi Anda sudah kalah. Ulangi dan coba bertahan dengan teknik yang benar.'); return true; }

  if (EG.count >= d.limit) {
    if (d.goal === 'hold' && cp > -150) { egFinish('ok', `Anda bertahan ${d.limit} langkah tanpa kalah. Remis, latihan selesai!`); return true; }
    egFinish('bad', `Batas ${d.limit} langkah tercapai. ${d.goal === 'mate' ? 'Skakmat belum tercapai.' : 'Tujuan belum tercapai.'} Coba lagi dengan rencana yang lebih rapi.`);
    return true;
  }
  const u = res.lines[0] && res.lines[0].pv[0];
  await sleep(300);
  if (L.token !== my) return true;
  const mv = EG.chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  L.board.set({ fen: EG.chess.fen(), last: { from: mv.from, to: mv.to } });
  egMovesRender();
  if (egEndCheck(false)) return true;
  EG.busy = false;
  if (!EG.warned) feed(`Giliran Anda.`, 'info');
  L.board.set({ interactive: true });
  return true;
}

async function egHint() {
  if (EG.busy || EG.over) return;
  EG.busy = true; EG.hinted = true;
  const my = L.token;
  feed('Mesin mencari langkah terbaik…', 'info');
  const eng = await ensureEngine();
  const res = await eng.analyze(EG.chess.fen(), { depth: 16, multipv: 1 });
  if (L.token !== my || res.cancelled) return;
  const u = res.lines[0].pv[0];
  L.board.set({ arrows: [{ uci: u }], marks: [u.slice(0, 2)] });
  feed(`Langkah terbaik menurut Stockfish: ${uciToSan(EG.chess.fen(), u)}.`, 'info');
  EG.busy = false;
}

// =====================================================================
//  PELAJARI DARI KESALAHAN
// =====================================================================
const MK = { color: 'w', items: [], i: 0, solved: false, tries: 0 };
const BAD = ['inaccuracy', 'mistake', 'miss', 'blunder'];

function showMistakes() {
  const a = L.getAnalysis();
  if (!a) { showHub(); return; }
  L.mode = 'mistakes';
  resetBoard();
  const h = a.game.headers || {};
  const name = (c) => (c === 'w' ? h.White : h.Black) || (c === 'w' ? 'Putih' : 'Hitam');
  // pilih sisi yang kesalahannya lebih banyak sebagai bawaan
  const cnt = (c) => a.review.moves.filter((r, i) => a.game.moves[i].color === c && BAD.includes(r.cls)).length;
  MK.color = cnt('w') >= cnt('b') ? 'w' : 'b';
  $('lSide').innerHTML = `<div class="card">${head('Pelajari dari kesalahan')}
    <p class="muted" style="margin:0 0 10px">Game: ${esc(name('w'))} vs ${esc(name('b'))}. Pilih sisi yang ingin Anda latih:</p>
    <div class="seg"><button class="segbtn" data-c="w">${esc(name('w'))} (${cnt('w')})</button><button class="segbtn" data-c="b">${esc(name('b'))} (${cnt('b')})</button></div></div>
    <div id="mkBody"></div>`;
  $('lBack').onclick = showHub;
  document.querySelectorAll('.segbtn').forEach((b) => { b.onclick = () => { MK.color = b.dataset.c; startMistakes(); }; });
  startMistakes();
}

function startMistakes() {
  const a = L.getAnalysis();
  document.querySelectorAll('.segbtn').forEach((b) => b.classList.toggle('on', b.dataset.c === MK.color));
  MK.items = [];
  a.review.moves.forEach((r, i) => { if (a.game.moves[i].color === MK.color && BAD.includes(r.cls)) MK.items.push(i); });
  MK.items.sort((x, y) => a.review.moves[y].loss - a.review.moves[x].loss);
  MK.i = 0;
  if (!MK.items.length) {
    $('mkBody').innerHTML = `<div class="card"><b>Tidak ada kesalahan berarti untuk sisi ini.</b><p class="muted" style="margin:6px 0 0">Tidak ada langkah berklasifikasi Kurang akurat, Kesalahan, Terlewat, atau Blunder.</p></div>`;
    L.board.set({ fen: a.game.fens[0], interactive: false });
    return;
  }
  mkLoad();
}

function mkLoad() {
  const a = L.getAnalysis();
  const my = ++L.token;
  const idx = MK.items[MK.i];
  const m = a.game.moves[idx];
  const r = a.review.moves[idx];
  MK.solved = false; MK.tries = 0; MK.idx = idx;
  const cl = CLASSES[r.cls];
  const num = Math.floor(idx / 2) + 1;
  strips(`${chip(m.color === 'w' ? 'b' : 'w')}<span class="pname">Lawan</span>`, `${chip(m.color)}<span class="pname">Anda</span>`);
  L.board.set({ fen: m.fenBefore, flipped: m.color === 'b', last: idx > 0 ? { from: a.game.moves[idx - 1].from, to: a.game.moves[idx - 1].to } : null, badge: null, arrows: [], marks: [], bad: null, interactive: true });
  $('mkBody').innerHTML = `<div class="card"><div class="muted">Kesalahan ${MK.i + 1} dari ${MK.items.length}</div>
    <div class="ctitle" style="margin-top:6px"><span class="cdot">${classIcon(r.cls, 26)}</span><span>Langkah ${num}${m.color === 'w' ? '.' : '...'} ${esc(m.san)} — ${cl.label}</span></div>
    <p class="muted" style="margin:8px 0 0">Di game, Anda memainkan ${esc(m.san)} dan peluang menang turun sekitar ${r.loss.toFixed(0)} poin persen. Temukan langkah yang lebih baik.</p>
    <div id="lFeed" class="lfeed info" style="margin-top:10px">Giliran Anda.</div>
    <div class="row-btns"><button class="btn" id="mkShow">Tunjukkan jawaban</button><button class="btn primary" id="mkNext" ${MK.i + 1 >= MK.items.length ? 'hidden' : ''}>Berikutnya</button></div></div>`;
  $('mkShow').onclick = () => {
    const u = a.review.moves[idx].bestUci;
    L.board.set({ arrows: [{ uci: u }], marks: [u.slice(0, 2)] });
    feed(`Langkah terbaik: ${uciToSan(m.fenBefore, u)}.`, 'info');
  };
  $('mkNext').onclick = () => { MK.i++; mkLoad(); };
  void my;
}

function mkMove(from, to, promo) {
  const a = L.getAnalysis();
  const idx = MK.idx;
  if (MK.solved) return false;
  const m = a.game.moves[idx];
  const uci = from + to + (promo || '');
  const best = a.review.moves[idx].bestUci;
  let ok = uci === best;
  const ev = a.evals[idx];
  if (!ok && ev && ev.lines[1] && ev.lines[1].pv[0] === uci) {
    // langkah terbaik ke-2 dianggap benar bila hampir sama bagusnya (selisih peluang menang <= 4 poin persen)
    const w1 = moverPct(ev.lines[0].ev, m.color), w2 = moverPct(ev.lines[1].ev, m.color);
    ok = w1 - w2 <= 4;
  }
  if (ok) {
    MK.solved = true;
    const c = new Chess(m.fenBefore);
    const mv = c.move({ from, to, promotion: promo });
    L.board.set({ fen: c.fen(), last: { from: mv.from, to: mv.to }, interactive: false, arrows: [], marks: [], bad: null });
    const pv = pvToSan(m.fenBefore, ev.lines[0].pv, 6).join(' ');
    feed(`Benar! ${mv.san} adalah langkah yang lebih baik. Jalur mesin: ${pv}`, 'ok');
    return true;
  }
  MK.tries++;
  L.board.set({ bad: to, interactive: true });
  setTimeout(() => L.board.set({ bad: null }), 600);
  feed(uci === m.uci ? 'Itu langkah yang sama dengan di game. Cari yang lain.' : 'Bukan yang terbaik. Coba lagi.', 'bad');
  return true;
}

// ---------- Penghubung ----------
function onBoardMove(from, to, promo) {
  switch (L.mode) {
    case 'puzzle': return pzMove(from, to, promo);
    case 'drill': { egMove(from, to, promo); return true; }
    case 'mistakes': return mkMove(from, to, promo);
    default: return false;
  }
}

export function initLearn({ getAnalysis }) {
  L.getAnalysis = getAnalysis;
  L.board = new Board($('lboard'), $('larrows'), { onMove: onBoardMove, promoEl: $('promo') });
  window.__learn = { L, PZ, EG, MK }; // untuk pengujian
  showHub();
}

export function showLearn() {
  if (L.mode === 'hub') showHub();
  else if (L.mode === 'mistakes') { /* biarkan */ }
}

export function leaveLearn() { L.token++; if (L.engine && L.engine.ready) L.engine.stop(); }
