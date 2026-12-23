// Touch: drag anywhere to steer, a second finger brakes, the paddler does the rest.
import { clamp } from './util.js'; import { mobile } from './load.js';
export class Touch {
  constructor(g) { this.g = g; this.used = mobile; this.p = new Map(); this.st = 0; if (mobile) document.body.dataset.touch = 1; const ui = (e) => e.target.closest?.('button');
    addEventListener('pointerdown', (e) => { if (ui(e)) return; if (e.pointerType === 'touch') { this.used = true; document.body.dataset.touch = 1; this.p.set(e.pointerId, { x0: e.clientX, x: e.clientX }); } else if (g.state === 'title') g.press(); });
    addEventListener('pointermove', (e) => { const q = this.p.get(e.pointerId); if (!q) return; q.x = e.clientX; const R = this.reach(); q.x0 = clamp(q.x0, q.x - R, q.x + R); });
    // sound may only start from a finished tap on iPhones
    addEventListener('pointerup', (e) => { const had = this.p.delete(e.pointerId); if (had && !ui(e) && g.state === 'title') { this.full(); g.press(); } }); addEventListener('pointercancel', (e) => this.p.delete(e.pointerId));
    addEventListener('contextmenu', (e) => { if (this.used) e.preventDefault(); });
    const turn = matchMedia('(orientation:portrait)'), chk = () => { if (this.used && turn.matches && g.state === 'run' && !g.paused) g.pause(true); }; turn.addEventListener('change', chk); }
  reach() { return clamp(Math.min(innerWidth, innerHeight) * .24, 60, 120); }
  full() { if (this.asked || !mobile) return; this.asked = true; const d = document.documentElement; d.requestFullscreen?.({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape')).catch(() => {}); }
  read(dt, state) { const f = [...this.p.values()], q = f[0], br = f.length > 1 ? 1 : 0; let t = q ? (q.x - q.x0) / this.reach() : 0; t = Math.sign(t) * Math.max(0, Math.abs(t) - .06) / .94; t = Math.sign(t) * Math.abs(t) ** 1.25; this.st += (t - this.st) * (1 - Math.exp(-dt * (q ? 16 : 9))); const st = clamp(this.st, -1, 1);
    if (state === 'sea' && !f.length) return { steer: 0, drive: 0, brake: 0 }; return { steer: Math.abs(st) < .01 ? 0 : st, drive: !br && (state === 'sea' ? Math.abs(st) < .2 : Math.abs(st) < .45) ? 1 : 0, brake: br }; }
}
