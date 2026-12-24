// Runs the bundled paragon2 engine in a worker thread. One team at a time; only the newest waiting request is kept.
import { Worker } from 'node:worker_threads';

const MAX_CRASHES = 3;
const PATIENCE_MS = 20000;

export class LocalEngine {
  constructor({ file = new URL('./paragon2-worker.js', import.meta.url), patienceMs = PATIENCE_MS } = {}) {
    Object.assign(this, { file, patienceMs, worker: null, busy: null, waiting: null, crashes: 0 });
  }

  // Resolves to an analysis, or null if there is none (unknown Pokémon, superseded, or the engine failed).
  ask(req) {
    return new Promise((done) => {
      if (this.crashes >= MAX_CRASHES || this.closed) return done(null);
      this.waiting?.done(null);
      this.waiting = { req, done };
      this.next();
    });
  }

  next() {
    if (this.busy || !this.waiting) return;
    this.busy = this.waiting; this.waiting = null;
    this.worker ??= this.start();
    this.timer = setTimeout(() => this.fail(this.worker, new Error('no answer')), this.patienceMs);
    this.timer.unref();
    this.worker.postMessage(this.busy.req);
  }

  start() {
    const w = new Worker(this.file);
    w.unref();
    w.on('message', ({ result, error }) => {
      if (w !== this.worker) return;
      if (error) console.warn(`[paragon2] ${error}`); else this.crashes = 0;
      this.settle(result ?? null);
    });
    w.on('error', (e) => this.fail(w, e));
    return w;
  }

  fail(w, e) {
    if (w !== this.worker) return;
    this.crashes++;
    console.warn(`[paragon2] analysis stopped: ${e.message}${this.crashes >= MAX_CRASHES ? ' (off until restart; type weaknesses still show)' : ''}`);
    this.worker = null;
    w.terminate();
    if (this.busy && !this.busy.retried && !this.waiting && this.crashes < MAX_CRASHES) this.waiting = { ...this.busy, retried: true, done: this.busy.done };
    if (this.waiting?.retried) this.busy = null;
    this.settle(null);
  }

  settle(result) {
    clearTimeout(this.timer);
    const b = this.busy; this.busy = null;
    b?.done(result);
    if (this.crashes >= MAX_CRASHES) { this.waiting?.done(null); this.waiting = null; }
    this.next();
  }

  close() {
    this.closed = true;
    clearTimeout(this.timer);
    this.busy?.done(null); this.waiting?.done(null);
    this.busy = this.waiting = null;
    const w = this.worker; this.worker = null;
    return w?.terminate();
  }
}
