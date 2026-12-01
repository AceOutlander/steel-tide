// Start-up progress. Three stages fill the bar on the loading screen:
//   scripts  the game's own code arriving (counted by js/boot.js as each file lands)
//   files    the people and cosmetics files the game waits for, by bytes (loading.fetch and loading.track)
//   build    making the textures, the sea, the islands and the fleets (main.js reports each step)
// Files are fetched with plain addresses (no "?v=" on them), so the browser keeps them: on a return visit it only asks
// the server whether a file has changed, and takes it again only if it has. A new version of a file is a new file on the
// server under the same name; nothing here needs a version number.
const SHARE = { scripts: 0.15, files: 0.4, build: 0.45 }, ORDER = ['scripts', 'files', 'build'];
const mb = (n) => (n / 1048576).toFixed(1);

export const loading = {
  stage: { scripts: 0, files: 0, build: 0 }, text: '', parts: new Map(), cache: new Map(), done: false, t0: performance.now(), times: {},
  // one waited-for file: id, bytes so far, bytes in all (a guess until the server says)
  track(id, got, total) {
    const p = this.parts.get(id) || { got: 0, total: 0 }; p.got = got; if (total > 0) p.total = total; this.parts.set(id, p);
    let g = 0, t = 0; for (const q of this.parts.values()) { t += q.total || q.got; g += Math.min(q.got, q.total || q.got); }
    this.bytes = [g, t]; this.set('files', t ? g / t : 0);
  },
  bytes: [0, 0],
  set(stage, frac, text) { if (this.done) return; this.stage[stage] = Math.max(this.stage[stage], Math.min(1, frac)); if (text) this.text = text; this.paint(); },
  fraction() { let f = 0; for (const k of ORDER) f += SHARE[k] * this.stage[k]; return f; },
  mark(name) { this.times[name] = Math.round(performance.now() - this.t0); },
  paint() {
    const bar = document.getElementById('boot-fill'), txt = document.getElementById('boot-text'); if (!bar || !txt) return;
    const pct = Math.round(this.fraction() * 100); bar.style.width = Math.max(3, pct) + '%';
    const [g, t] = this.bytes, files = this.stage.files < 1 && t > 0 ? ` · ${mb(g)} of ${mb(t)} MB` : '';
    txt.textContent = (this.text || 'Raising steam') + files + ` · ${pct}%`;
    const box = bar.parentNode; if (box) { box.setAttribute('role', 'progressbar'); box.setAttribute('aria-valuemin', '0'); box.setAttribute('aria-valuemax', '100'); box.setAttribute('aria-valuenow', String(pct)); }
  },
  finish() { this.stage.scripts = this.stage.files = this.stage.build = 1; this.paint(); this.done = true; this.mark('ready'); },
  // Fetch a file the start-up waits for, with its bytes counted. Asked for twice (js/boot.js starts the people files
  // early), it is fetched once. as: 'arrayBuffer' | 'json' | 'blob'. guess: its likely size, until the server says.
  fetch(url, as = 'arrayBuffer', guess = 0) {
    const key = as + ' ' + url; let p = this.cache.get(key); if (p) return p;
    p = (async () => {
      const r = await fetch(url); if (!r.ok) throw new Error(url.split('/').pop() + ' ' + r.status);
      const enc = r.headers.get('Content-Encoding'), len = enc && enc !== 'identity' ? 0 : +r.headers.get('Content-Length') || 0, total = len || guess;
      this.track(url, 0, total);
      if (!r.body || !r.body.getReader) { const v = await r[as](); this.track(url, total || 1, total || 1); return v; }
      const rd = r.body.getReader(), chunks = []; let got = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; chunks.push(value); got += value.length; this.track(url, got, Math.max(total, got)); }
      this.track(url, got, got);
      const all = new Uint8Array(got); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
      if (as === 'json') return JSON.parse(new TextDecoder().decode(all));
      if (as === 'blob') return new Blob([all], { type: r.headers.get('Content-Type') || '' });
      return all.buffer;
    })();
    this.cache.set(key, p); p.catch(() => this.cache.delete(key)); return p;
  },
};
// a frame's pause, so the bar is drawn between two heavy start-up steps (not while the page is hidden: frames stop there)
export const breathe = () => new Promise((r) => { if (document.hidden) { setTimeout(r, 0); return; } let done = false; const go = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(() => setTimeout(go, 0)); setTimeout(go, 120); });
