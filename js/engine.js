// Pembungkus UCI untuk Stockfish (Web Worker). Eval dikonversi ke sudut pandang PUTIH.
import { terminalEval } from './core.js?v=8';

const ENGINE_PATH = 'engine/stockfish-19-lite-single.js';

export class Engine {
  constructor(path = ENGINE_PATH) {
    this.path = path;
    this.worker = null;
    this.listeners = new Set();
    this.busy = null; // { resolve, fen, lines, ... }
    this.ready = false;
  }

  _send(cmd) { this.worker.postMessage(cmd); }

  _waitFor(re) {
    return new Promise((resolve) => {
      const fn = (line) => { if (re.test(line)) { this.listeners.delete(fn); resolve(line); } };
      this.listeners.add(fn);
    });
  }

  async init() {
    if (this.ready) return;
    this.worker = new Worker(this.path);
    this.worker.onmessage = (e) => {
      const line = typeof e.data === 'string' ? e.data : String(e.data);
      for (const fn of [...this.listeners]) fn(line);
    };
    this.worker.onerror = (e) => { this.error = e.message || 'Worker error'; };
    const uciok = this._waitFor(/^uciok/);
    this._send('uci');
    await uciok;
    this._send('setoption name Hash value 32');
    const ok = this._waitFor(/^readyok/);
    this._send('isready');
    await ok;
    this.ready = true;
  }

  terminate() { try { this.worker && this.worker.terminate(); } catch {} this.worker = null; this.ready = false; }

  // Batalkan pencarian yang sedang berjalan dan tunggu sampai selesai.
  async stop() {
    if (!this.busy) return;
    const cur = this.busy;
    cur.cancelled = true;
    this._send('stop');
    await cur.done;
  }

  /**
   * Analisis satu posisi.
   * @returns {Promise<{lines:[{ev,pv,depth}], cancelled:boolean}>}
   */
  async analyze(fen, { depth = 14, multipv = 2, onInfo = null } = {}) {
    await this.stop();
    const term = terminalEval(fen);
    if (term) return { lines: [{ ev: term, pv: [], depth: 0 }], cancelled: false };

    const white = fen.split(' ')[1] === 'w';
    const lines = [];
    const job = { cancelled: false };
    job.done = new Promise((resolve) => { job.finish = resolve; });
    this.busy = job;

    const onLine = (line) => {
      if (line.startsWith('info') && line.includes(' pv ') && line.includes(' score ')) {
        if (/ (lowerbound|upperbound)/.test(line)) return;
        const mpv = parseInt((line.match(/ multipv (\d+)/) || [0, 1])[1], 10);
        const d = parseInt((line.match(/ depth (\d+)/) || [0, 0])[1], 10);
        const sc = line.match(/ score (cp|mate) (-?\d+)/);
        if (!sc) return;
        let v = parseInt(sc[2], 10);
        if (!white) v = -v;
        const ev = sc[1] === 'cp' ? { cp: v } : { mate: v };
        const pv = line.split(' pv ')[1].trim().split(/\s+/);
        lines[mpv - 1] = { ev, pv, depth: d };
        if (onInfo) onInfo(lines.filter(Boolean), d);
      } else if (line.startsWith('bestmove')) {
        this.listeners.delete(onLine);
        this.busy = null;
        job.finish();
        resolveFn({ lines: lines.filter(Boolean), cancelled: job.cancelled });
      }
    };
    let resolveFn;
    const p = new Promise((r) => { resolveFn = r; });
    this.listeners.add(onLine);
    this._send('stop');
    this._send(`setoption name MultiPV value ${multipv}`);
    this._send(`position fen ${fen}`);
    this._send(`go depth ${depth}`);
    return p;
  }
}
