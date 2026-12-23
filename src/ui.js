export const fmt = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${(Math.floor(s * 10) / 10).toFixed(1)}`; };
const f2 = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`; };
export const MEDALS = [['Gold', 44], ['Silver', 49], ['Bronze', 58]];
const medal = (t) => MEDALS.find(m => t <= m[1]), next = (t) => [...MEDALS].reverse().find(m => t > m[1]);
const $ = (i) => document.getElementById(i);
export class UI {
  constructor(g) { this.g = g; document.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => { const a = b.dataset.act; if (a === 'start') g.press(); if (a === 'again') { g.reset(); g.go(); } if (a === 'resume') g.pause(false); })); }
  load(f) { $('bar').style.transform = `scaleX(${Math.min(1, f)})`; }
  show(n) { document.body.dataset.ui = n; if (n === 'title') { const b = this.g.best; $('best').textContent = b ? `Best ${f2(b.t)}${medal(b.t) ? `, ${medal(b.t)[0].toLowerCase()}` : ''}` : `Bronze is ${f2(MEDALS[2][1])}`; } }
  update(t, v, s) { const k = Math.round(v * 3.6); if (k !== this._k) { $('kmh').textContent = k; this._k = k; } const q = fmt(this.g.finished ?? t); if (q !== this._q) { $('clock').textContent = q; this._q = q; } if (this.hT && performance.now() > this.hT) { $('note').className = ''; this.hT = 0; } }
  note(h, c, ms) { const n = $('note'); n.innerHTML = h; n.className = 'on ' + c; this.hT = performance.now() + ms; }
  split(t, b) { if (b == null) this.note('<i>Split</i>' + f2(t), 'sp', 2200); else { const d = t - b; this.note(`<i>Split</i>${d < 0 ? '−' : '+'}${Math.abs(d).toFixed(2)}`, d < 0 ? 'sp up' : 'sp down', 2200); } }
  splitClear() { $('note').className = ''; } hint(h) { this.note(h, 'hint', 1500); } toast(h) { this.note(h, 'hint', 1200); }
  done(r) { $('dt').textContent = f2(r.t); $('dr').textContent = r.rec ? (r.prev ? `New best, ${(r.prev.t - r.t).toFixed(2)} s faster` : 'First time down') : `${(r.t - r.best.t).toFixed(2)} s off your best`; { const m = medal(r.t), n = next(r.t); $('dm').textContent = m ? `${m[0]}${n ? `, ${(r.t - n[1]).toFixed(1)} s to ${n[0].toLowerCase()}` : ''}` : `${(r.t - n[1]).toFixed(1)} s to bronze`; $('dm').style.setProperty('--m', m ? { Gold: '#f5c400', Silver: '#cfd6da', Bronze: '#c98549' }[m[0]] : 'transparent'); } $('dv').textContent = `${Math.round(r.v * 3.6)} km/h`; $('dh').textContent = r.hits; $('da').textContent = `${r.air.toFixed(1)} s`; $('dc').textContent = r.close; $('dw').textContent = r.saves; this.show('done'); }
}
