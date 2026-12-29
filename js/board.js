// Papan catur interaktif yang dipakai fitur Belajar (teka-teki, permainan akhir, pelajari kesalahan).
import { Chess } from '../lib/chess.js?v=8';
import { classIcon } from './core.js?v=8';

const FILES = 'abcdefgh';
const PIECE_IMG = (color, type) => `pieces/${color}${type.toUpperCase()}.svg`;

export class Board {
  /**
   * @param {HTMLElement} el  elemen grid papan (#lboard)
   * @param {SVGElement} arrowsEl  lapisan panah
   * @param {object} opts  { onMove(from,to,promo) => boolean, promoEl }
   */
  constructor(el, arrowsEl, opts = {}) {
    this.el = el;
    this.arrowsEl = arrowsEl;
    this.onMove = opts.onMove || (() => false);
    this.promoEl = opts.promoEl;
    this.state = { fen: new Chess().fen(), flipped: false, last: null, badge: null, arrows: [], marks: [], interactive: false, bad: null };
    this.chess = new Chess();
    this.selected = null;
    this.legal = new Map();
    el.addEventListener('pointerdown', (e) => this._down(e));
  }

  set(patch) {
    Object.assign(this.state, patch);
    if ('fen' in patch) { this.selected = null; this.legal.clear(); }
    this.chess = new Chess(this.state.fen);
    this._render();
  }

  turn() { return this.chess.turn(); }

  _render() {
    const { flipped, last, badge, marks, bad } = this.state;
    const b = this.chess.board();
    const lm = last ? new Set([last.from, last.to]) : new Set();
    const mk = new Set(marks);
    const frag = document.createDocumentFragment();
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const rank = flipped ? r : 7 - r;
        const file = flipped ? 7 - f : f;
        const sq = FILES[file] + (rank + 1);
        const d = document.createElement('div');
        d.className = 'sq ' + ((file + rank) % 2 === 0 ? 'dark' : 'light');
        d.dataset.sq = sq;
        if (lm.has(sq)) d.classList.add('hl');
        if (this.selected === sq) d.classList.add('sel');
        if (mk.has(sq)) d.classList.add('mark');
        if (bad === sq) d.classList.add('bad');
        if (f === 0) { const c = document.createElement('span'); c.className = 'coord rank'; c.textContent = rank + 1; d.appendChild(c); }
        if (r === 7) { const c = document.createElement('span'); c.className = 'coord file'; c.textContent = FILES[file]; d.appendChild(c); }
        const p = b[7 - rank][file];
        if (p) {
          const img = document.createElement('img');
          img.className = 'piece'; img.src = PIECE_IMG(p.color, p.type); img.alt = ''; img.draggable = false;
          d.appendChild(img);
        }
        if (this.legal.has(sq)) { const dot = document.createElement('div'); dot.className = 'dot' + (p ? ' cap' : ''); d.appendChild(dot); }
        if (badge && badge.sq === sq) {
          const bd = document.createElement('div');
          bd.className = 'badge'; bd.innerHTML = classIcon(badge.cls, 40);
          d.appendChild(bd);
        }
        frag.appendChild(d);
      }
    }
    this.el.replaceChildren(frag);
    this._arrows();
  }

  _center(sq) {
    const file = FILES.indexOf(sq[0]);
    const rank = parseInt(sq[1], 10) - 1;
    const f = this.state.flipped;
    return [((f ? 7 - file : file) + 0.5) * 100, ((f ? rank : 7 - rank) + 0.5) * 100];
  }

  _arrows() {
    let html = '';
    for (const a of this.state.arrows) {
      const [x1, y1] = this._center(a.uci.slice(0, 2));
      const [x2, y2] = this._center(a.uci.slice(2, 4));
      const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
      const ux = dx / len, uy = dy / len, px = -uy, py = ux;
      const bx = x2 - ux * 34, by = y2 - uy * 34;
      const sx = x1 + ux * 18, sy = y1 + uy * 18;
      const c = a.color || '#81b64c';
      html += `<g opacity="${a.opacity ?? 0.85}" fill="${c}" stroke="${c}"><line x1="${sx}" y1="${sy}" x2="${bx}" y2="${by}" stroke-width="14"/><polygon stroke="none" points="${x2},${y2} ${bx + px * 26},${by + py * 26} ${bx - px * 26},${by - py * 26}"/></g>`;
    }
    this.arrowsEl.innerHTML = html;
  }

  _select(sq) {
    this.selected = sq;
    this.legal = new Map();
    for (const m of this.chess.moves({ square: sq, verbose: true })) this.legal.set(m.to, m);
  }

  _clear() { this.selected = null; this.legal.clear(); }

  _try(from, to) {
    const mv = this.legal.get(to);
    if (!mv) return false;
    if (mv.promotion) { this._askPromo(from, to, mv.color); return true; }
    this._clear();
    const consumed = this.onMove(from, to, undefined);
    if (!consumed) this._render();
    return true;
  }

  _askPromo(from, to, color) {
    const box = this.promoEl;
    box.innerHTML = '';
    for (const t of ['q', 'r', 'b', 'n']) {
      const btn = document.createElement('button');
      btn.innerHTML = `<img src="${PIECE_IMG(color, t)}" alt="">`;
      btn.setAttribute('aria-label', { q: 'Menteri', r: 'Benteng', b: 'Gajah', n: 'Kuda' }[t]);
      btn.onclick = () => {
        box.classList.add('hidden');
        this._clear();
        const consumed = this.onMove(from, to, t);
        if (!consumed) this._render();
      };
      box.appendChild(btn);
    }
    const target = this.el.querySelector(`.sq[data-sq="${to}"]`).getBoundingClientRect();
    box.style.left = Math.max(8, target.left - 100) + 'px';
    box.style.top = Math.max(8, target.top) + 'px';
    box.classList.remove('hidden');
  }

  _down(e) {
    if (e.button !== 0 || !this.state.interactive) return;
    if (this.promoEl) this.promoEl.classList.add('hidden');
    const sqEl = e.target.closest('.sq');
    if (!sqEl) return;
    const sq = sqEl.dataset.sq;
    if (this.selected && this.legal.has(sq)) { this._try(this.selected, sq); return; }
    const p = this.chess.get(sq);
    if (p && p.color === this.chess.turn()) {
      try { e.target.releasePointerCapture(e.pointerId); } catch {}
      this._select(sq);
      this._render();
      this._drag(e, sq, p);
    } else { this._clear(); this._render(); }
  }

  _drag(e, from, p) {
    const pieceEl = this.el.querySelector(`.sq[data-sq="${from}"] .piece`);
    if (pieceEl) pieceEl.classList.add('dragging');
    const size = this.el.getBoundingClientRect().width / 8;
    const ghost = document.createElement('img');
    ghost.src = PIECE_IMG(p.color, p.type); ghost.className = 'drag-ghost';
    ghost.style.width = ghost.style.height = size + 'px';
    const move = (ev) => { ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px'; };
    move(e);
    document.body.appendChild(ghost);
    const end = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      ghost.remove();
    };
    const up = (ev) => {
      end();
      const el = document.elementFromPoint(ev.clientX, ev.clientY);
      const t = el && el.closest && el.closest('.sq');
      if (t && t.dataset.sq !== from && this.legal.has(t.dataset.sq)) { this._try(from, t.dataset.sq); return; }
      if (t && t.dataset.sq !== from) this._clear();
      this._render();
    };
    const cancel = () => { end(); this._render(); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel, { once: true });
  }
}
