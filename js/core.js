// Logika inti analisis: tanpa DOM, sehingga bisa diuji di Node.
import { Chess } from '../lib/chess.js?v=8';

export const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

// ---------- Konversi evaluasi ----------
// ev = { cp?: number, mate?: number } dari sudut pandang PUTIH.
export function evToCp(ev) {
  if (ev.mate === 0) return ev.winner === 'w' ? 10000 : -10000;
  if (ev.mate != null) return Math.sign(ev.mate) * 10000;
  return ev.cp;
}

// Peluang menang putih (0..100). Rumus logistik yang dipakai Lichess.
export function winPct(ev) {
  if (ev.mate === 0) return ev.winner === 'w' ? 100 : 0;
  if (ev.mate != null) return ev.mate > 0 ? 100 : 0;
  const cp = Math.max(-1000, Math.min(1000, evToCp(ev)));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

export function evLabel(ev) {
  if (!ev) return '';
  if (ev.mate != null) return ev.mate === 0 ? '#' : (ev.mate > 0 ? '+M' : '-M') + Math.abs(ev.mate);
  const v = ev.cp / 100;
  return (v > 0 ? '+' : '') + v.toFixed(1);
}

export function moverPct(ev, color) {
  const w = winPct(ev);
  return color === 'w' ? w : 100 - w;
}

// ---------- Parsing ----------
export function firstGameText(text) {
  const t = text.replace(/\r/g, '').trim();
  const parts = t.split(/\n\s*\n(?=\[Event )/);
  return parts[0];
}

export function parseInput(text) {
  const raw = (text || '').trim();
  if (!raw) throw new Error('Kosong. Tempel PGN atau FEN terlebih dahulu.');
  const chess = new Chess();
  let startFen = new Chess().fen();
  let headers = {};
  const looksFen = /^[rnbqkpRNBQKP1-8]+(\/[rnbqkpRNBQKP1-8]+){7}\s+[wb]\s+/.test(raw) && !raw.includes('[');
  if (looksFen) {
    try { chess.load(raw); } catch (e) { throw new Error('FEN tidak valid.'); }
    startFen = chess.fen();
    return { headers: { SetUp: '1', FEN: startFen }, startFen, moves: [], fens: [startFen], fenOnly: true };
  }
  try {
    chess.loadPgn(firstGameText(raw));
  } catch (e) {
    throw new Error('PGN tidak bisa dibaca: ' + (e.message || e));
  }
  headers = chess.getHeaders();
  const hist = chess.history({ verbose: true });
  if (!hist.length) throw new Error('PGN tidak berisi langkah.');
  startFen = hist[0].before;
  const moves = hist.map((m) => ({
    san: m.san, uci: m.from + m.to + (m.promotion || ''), from: m.from, to: m.to,
    color: m.color, piece: m.piece, captured: m.captured || null, promotion: m.promotion || null,
    flags: m.flags, fenBefore: m.before, fenAfter: m.after,
  }));
  const fens = [startFen, ...moves.map((m) => m.fenAfter)];
  return { headers, startFen, moves, fens, fenOnly: false };
}

export function epd(fen) { return fen.split(' ').slice(0, 4).join(' '); }

// Konversi PV (UCI) -> SAN dari sebuah FEN. Aman terhadap PV yang terpotong.
export function pvToSan(fen, pv, max = 8) {
  const c = new Chess(fen);
  const out = [];
  const startNum = parseInt(fen.split(' ')[5] || '1', 10);
  let turn = c.turn();
  let num = startNum;
  for (const u of pv.slice(0, max)) {
    try {
      const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
      const prefix = turn === 'w' ? `${num}.` : (out.length === 0 ? `${num}...` : '');
      out.push((prefix ? prefix + ' ' : '') + m.san);
      if (turn === 'b') num++;
      turn = turn === 'w' ? 'b' : 'w';
    } catch { break; }
  }
  return out;
}

export function uciToSan(fen, uci) {
  try {
    const c = new Chess(fen);
    return c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san;
  } catch { return uci; }
}

// ---------- Klasifikasi ----------
export const CLASSES = {
  brilliant:  { label: 'Brilian',          sym: '!!', color: '#26c2a3' },
  great:      { label: 'Hebat',            sym: '!',  color: '#749bbf' },
  best:       { label: 'Terbaik',          sym: '★',  color: '#81b64c' },
  excellent:  { label: 'Sangat baik',      sym: '+',  color: '#96bc4b' },
  good:       { label: 'Baik',             sym: '✓',  color: '#a3b585' },
  book:       { label: 'Buku',             sym: 'B',  color: '#a88865' },
  inaccuracy: { label: 'Kurang akurat',    sym: '?!', color: '#f7c631' },
  mistake:    { label: 'Kesalahan',        sym: '?',  color: '#ffa459' },
  miss:       { label: 'Terlewat',         sym: '×',  color: '#ff7769' },
  blunder:    { label: 'Blunder',          sym: '??', color: '#fa412d' },
};
export const CLASS_ORDER = ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder'];

// ---------- Ikon klasifikasi (SVG buatan sendiri, gaya lingkaran + glif putih) ----------
const EXCL = (x, sc = 1) => `<g transform="translate(${x} 10) scale(${sc}) translate(${-x} -10)"><rect x="${x - 1.15}" y="3.6" width="2.3" height="7.9" rx="1.15" fill="#fff"/><circle cx="${x}" cy="15" r="1.5" fill="#fff"/></g>`;
const QUES = (x, sc = 1) => `<g transform="translate(${x} 10) scale(${sc}) translate(${-x} -10)"><path d="M${x - 2.7} 7.4a2.75 2.75 0 1 1 4.1 2.4c-1.1.7-1.4 1.2-1.4 2.4" fill="none" stroke="#fff" stroke-width="2.3" stroke-linecap="round"/><circle cx="${x}" cy="15.4" r="1.45" fill="#fff"/></g>`;
const GLYPH = {
  brilliant: EXCL(6.3, 0.9) + EXCL(13.7, 0.9),
  great: EXCL(10, 1),
  best: '<path fill="#fff" d="M10 3.2l2 4.2 4.6.6-3.4 3.2.9 4.6L10 13.4 5.9 15.8l.9-4.6L3.4 8l4.6-.6z"/>',
  // jempol (Material Design Icons "thumb_up", Apache-2.0), diperkecil ke tengah lingkaran
  excellent: '<g transform="translate(4.4 4.2) scale(.52)"><path fill="#fff" d="M1 21h4V9H1v12zm22-11c0-1.1-.9-2-2-2h-6.31l.95-4.57.03-.32c0-.41-.17-.79-.44-1.06L14.17 1 7.59 7.59C7.22 7.95 7 8.45 7 9v10c0 1.1.9 2 2 2h9c.83 0 1.54-.5 1.84-1.22l3.02-7.05c.09-.23.14-.47.14-.73v-2z"/></g>',
  good: '<path d="M5.2 10.4l3.2 3.2 6.4-6.8" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
  book: '<path fill="#fff" d="M3.6 5.6C6.2 4.6 8.4 4.9 10 6.2v9.4c-1.6-1.2-3.8-1.5-6.4-.6z"/><path fill="#fff" d="M16.4 5.6C13.8 4.6 11.6 4.9 10 6.2v9.4c1.6-1.2 3.8-1.5 6.4-.6z" opacity=".85"/>',
  inaccuracy: QUES(6.6, 0.82) + EXCL(14, 0.82),
  mistake: QUES(10, 1),
  miss: '<path d="M6.2 6.2l7.6 7.6M13.8 6.2l-7.6 7.6" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>',
  blunder: QUES(6.3, 0.82) + QUES(13.7, 0.82),
};
export function classIcon(cls, size = 20) {
  const c = CLASSES[cls];
  return `<svg class="cico" width="${size}" height="${size}" viewBox="0 0 20 20" role="img" aria-label="${c.label}"><circle cx="10" cy="10" r="10" fill="${c.color}"/>${GLYPH[cls]}</svg>`;
}

export function moveAccuracy(lossPct) {
  const a = 103.1668 * Math.exp(-0.04354 * lossPct) - 3.1669;
  return Math.max(0, Math.min(100, a));
}

// Apakah langkah ini mengorbankan bidak (heuristik, perkiraan)?
function isSacrifice(move) {
  if (move.piece === 'p' || move.piece === 'k' || move.promotion) return false;
  const c = new Chess(move.fenAfter);
  const opp = c.turn();
  const own = opp === 'w' ? 'b' : 'w';
  const attackers = c.attackers(move.to, opp);
  if (!attackers.length) return false;
  const pv = VAL[move.piece];
  const cv = move.captured ? VAL[move.captured] : 0;
  let minAtt = 99;
  for (const sq of attackers) {
    const p = c.get(sq);
    if (p) minAtt = Math.min(minAtt, p.type === 'k' ? 99 : VAL[p.type]);
  }
  const defended = c.attackers(move.to, own).length > 0;
  const lossIfTaken = pv - cv;
  if (lossIfTaken < 2) return false;
  if (minAtt < pv) return true;
  return !defended && minAtt !== 99;
}

// evals[i] = { lines:[{ev, pv:[uci..], depth}], ...} untuk fens[i]; ev dari sudut pandang putih.
export function classifyGame(game, evals, openings = {}) {
  const res = [];
  let inBook = true;
  let opening = null;
  const openingAt = [null];
  for (let i = 0; i < game.moves.length; i++) {
    const m = game.moves[i];
    const before = evals[i], after = evals[i + 1];
    const color = m.color;
    const top = before.lines[0];
    const wB = moverPct(top.ev, color);
    const wA = moverPct(after.lines[0].ev, color);
    const bestUci = top.pv[0];
    const played = m.uci;
    // Jika langkah yang dimainkan = pilihan mesin, selisih eval hanya noise kedalaman -> kerugian 0.
    const loss = played === bestUci ? 0 : Math.max(0, wB - wA); // poin persen
    const ep = loss / 100;
    const isBest = played === bestUci || loss < 0.5;

    let cls;
    const key = epd(m.fenAfter);
    if (inBook && openings[key]) {
      cls = 'book';
      opening = openings[key];
    } else {
      inBook = false;
      if (isBest) cls = 'best';
      else if (ep <= 0.02) cls = 'excellent';
      else if (ep <= 0.05) cls = 'good';
      else if (ep <= 0.10) cls = 'inaccuracy';
      else if (ep <= 0.20) cls = 'mistake';
      else cls = 'blunder';

      // Hebat: satu-satunya langkah bagus (alternatif terbaik ke-2 jauh lebih buruk)
      if ((cls === 'best' || cls === 'excellent') && before.lines[1] && wB < 97) {
        const w2 = moverPct(before.lines[1].ev, color);
        // gunakan evaluasi langkah yang dimainkan bila bukan best
        const wPlayed = cls === 'best' ? wB : wA;
        if (wPlayed - w2 >= 15 && wPlayed >= 35) cls = 'great';
      }
      // Brilian: korbankan bidak tapi posisi tetap baik
      if ((cls === 'best' || cls === 'excellent' || cls === 'great') && wA >= 45 && wB < 97) {
        const prev = game.moves[i - 1];
        const isRecapture = prev && prev.captured && prev.to === m.to;
        if (!isRecapture && isSacrifice(m)) cls = 'brilliant';
      }
      // Terlewat: lawan baru saja melakukan kesalahan, tapi kesempatan tidak dimanfaatkan
      if ((cls === 'inaccuracy' || cls === 'mistake') && res[i - 1]) {
        const prevLoss = res[i - 1].loss;
        if (prevLoss >= 10 && wB >= 60) cls = 'miss';
      }
    }
    openingAt.push(opening);
    res.push({
      cls, loss, acc: cls === 'book' ? 100 : moveAccuracy(loss),
      bestUci, bestSan: bestUci ? uciToSan(m.fenBefore, bestUci) : null,
      wB, wA, evAfter: after.lines[0].ev, evBefore: top.ev,
    });
  }
  return { moves: res, openingAt, opening };
}

export function summarize(game, review) {
  const out = { w: { acc: null, counts: {} }, b: { acc: null, counts: {} } };
  for (const c of 'wb') for (const k of CLASS_ORDER) out[c].counts[k] = 0;
  const accs = { w: [], b: [] };
  review.moves.forEach((r, i) => {
    const c = game.moves[i].color;
    out[c].counts[r.cls]++;
    accs[c].push(r.acc);
  });
  for (const c of 'wb') {
    const a = accs[c];
    if (!a.length) continue;
    const arith = a.reduce((s, x) => s + x, 0) / a.length;
    const harm = a.length / a.reduce((s, x) => s + 1 / Math.max(x, 1), 0);
    out[c].acc = (arith + harm) / 2;
  }
  return out;
}

export function terminalEval(fen) {
  const c = new Chess(fen);
  if (c.isCheckmate()) return { mate: 0, winner: c.turn() === 'b' ? 'w' : 'b' };
  if (c.isDraw() || c.isStalemate()) return { cp: 0 };
  return null;
}
