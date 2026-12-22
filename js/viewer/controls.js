import { Vector3 } from '../../vendor/three/three.min.js';

const TAP_MOVE = 9, TAP_TIME = 450, DOUBLE_TIME = 320, DOUBLE_MOVE = 34;
const PHI_MIN = 0.06, PHI_MAX = Math.PI - 0.06;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * Ovládání kamery: jeden prst / levé tlačítko otáčí, dva prsty přibližují a posouvají,
 * pravé tlačítko posouvá, kolečko přibližuje ke kurzoru.
 */
export class Controls {
  constructor(el, camera, { onChange, onTap, onDoubleTap, onUserMove, retarget }) {
    Object.assign(this, { el, camera, onChange, onTap, onDoubleTap, onUserMove, retarget });
    this.now = { target: new Vector3(0, 0.85, 0), theta: 0, phi: Math.PI / 2, dist: 4 };
    this.goal = { target: this.now.target.clone(), theta: 0, phi: Math.PI / 2, dist: 4 };
    // `covered` = co teď zakrývají panely; `insets` = podle čeho je vycentrovaný záběr (mění se jen s pohybem kamery).
    this.covered = { top: 0, right: 0, bottom: 0, left: 0 };
    this.insets = { ...this.covered };
    this.insetsGoal = { ...this.covered };
    this.size = { w: 1, h: 1 };
    this.minDist = 0.03; this.maxDist = 9;
    this.stiffness = 22;
    this.anim = null;
    this.pointers = new Map();
    this.lastTap = null;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)');

    el.addEventListener('pointerdown', (e) => this.down(e));
    el.addEventListener('pointermove', (e) => this.move(e));
    el.addEventListener('pointerup', (e) => this.up(e));
    el.addEventListener('pointercancel', (e) => this.up(e, true));
    el.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    // iOS Safari: bez tohoto by dvojí klepnutí a gesta přibližovala celou stránku.
    for (const t of ['gesturestart', 'gesturechange', 'touchmove']) el.addEventListener(t, (e) => e.preventDefault(), { passive: false });
  }

  local(e) { const r = this.el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }

  down(e) {
    try { this.el.setPointerCapture(e.pointerId); } catch { /* ukazatel už zanikl */ }
    this.anim = null;
    const p = this.local(e);
    this.pointers.set(e.pointerId, { ...p, x0: p.x, y0: p.y, t0: e.timeStamp, button: e.button, pan: e.button > 0 || e.shiftKey, type: e.pointerType });
    if (this.pointers.size === 1) { this.moved = false; this.multi = false; this.velocity = { x: 0, y: 0, t: e.timeStamp }; }
    else { this.multi = true; this.gesture = this.pair(); }
  }

  pair() {
    const [a, b] = [...this.pointers.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) };
  }

  move(e) {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    const q = this.local(e);
    const dx = q.x - p.x, dy = q.y - p.y;
    if (!this.multi && !this.moved) {
      if (Math.hypot(q.x - p.x0, q.y - p.y0) < (p.type === 'mouse' ? 4 : TAP_MOVE)) return;
      this.moved = true;
      this.onUserMove?.();
      this.retarget?.();
    }
    p.x = q.x; p.y = q.y;
    this.stiffness = 26;
    if (this.multi) {
      if (this.pointers.size < 2) return;
      const g = this.pair(), was = this.gesture;
      this.pan(g.x - was.x, g.y - was.y);
      this.zoomAt(was.d / g.d, g.x, g.y);
      this.gesture = g;
      if (!this.moved) { this.moved = true; this.onUserMove?.(); }
    } else if (p.pan) this.pan(dx, dy);
    else {
      this.rotate(dx, dy);
      const v = this.velocity, dt = Math.max(1, e.timeStamp - v.t), k = Math.min(1, dt / 50);
      v.x += (dx / dt - v.x) * k; v.y += (dy / dt - v.y) * k; v.t = e.timeStamp;
    }
    this.onChange();
  }

  up(e, cancelled = false) {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    this.pointers.delete(e.pointerId);
    if (this.pointers.size) { if (this.pointers.size > 1) this.gesture = this.pair(); return; }
    if (cancelled || this.multi) return;
    if (this.moved) {
      if (!p.pan && !this.reduced.matches && e.timeStamp - this.velocity.t < 60) {
        this.stiffness = 7;
        this.rotate(this.velocity.x * 110, this.velocity.y * 110);
        this.onChange();
      }
      return;
    }
    if (p.button !== 0 || e.timeStamp - p.t0 > TAP_TIME) return;
    const tap = { x: p.x0, y: p.y0, t: e.timeStamp, touch: p.type !== 'mouse' };
    const last = this.lastTap;
    if (last && tap.t - last.t < DOUBLE_TIME && Math.hypot(tap.x - last.x, tap.y - last.y) < DOUBLE_MOVE) {
      this.lastTap = null;
      this.onDoubleTap(tap);
    } else {
      this.lastTap = tap;
      this.onTap(tap);
    }
  }

  wheel(e) {
    e.preventDefault();
    this.anim = null;
    this.onUserMove?.();
    const p = this.local(e);
    const unit = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? 200 : 1;
    this.stiffness = 16;
    this.zoomAt(Math.exp(clamp(e.deltaY * unit, -240, 240) * (e.ctrlKey ? 0.008 : 0.0016)), p.x, p.y);
    this.onChange();
  }

  rotate(dx, dy) {
    const k = Math.PI / Math.min(520, Math.max(300, Math.min(this.size.w, this.size.h)));
    this.goal.theta -= dx * k;
    this.goal.phi = clamp(this.goal.phi - dy * k, PHI_MIN, PHI_MAX);
  }

  /** Kolik metrů odpovídá jednomu pixelu v rovině cíle. */
  perPixel(dist) { return (2 * dist * Math.tan((this.camera.fov * Math.PI) / 360)) / this.size.h; }

  axes(s) {
    const sp = Math.sin(s.phi), cp = Math.cos(s.phi), st = Math.sin(s.theta), ct = Math.cos(s.theta);
    return { back: new Vector3(sp * st, cp, sp * ct), right: new Vector3(ct, 0, -st), up: new Vector3(-cp * st, sp, -cp * ct) };
  }

  pan(dx, dy) {
    const k = this.perPixel(this.goal.dist), { right, up } = this.axes(this.goal);
    this.goal.target.addScaledVector(right, -dx * k).addScaledVector(up, dy * k);
    this.clampTarget(this.goal.target);
  }

  clampTarget(t) { t.x = clamp(t.x, -1.1, 1.1); t.y = clamp(t.y, -0.3, 2.1); t.z = clamp(t.z, -0.7, 0.7); }

  /** Přiblížení, při kterém bod pod prstem nebo kurzorem zůstane na místě. */
  zoomAt(factor, x, y) {
    const g = this.goal, before = g.dist;
    g.dist = clamp(before * factor, this.minDist, this.maxDist);
    const f = g.dist / before, k = this.perPixel(before) * (1 - f), c = this.centre(), { right, up } = this.axes(g);
    g.target.addScaledVector(right, (x - c.x) * k).addScaledVector(up, -(y - c.y) * k);
    this.clampTarget(g.target);
  }

  /** Střed volné plochy, kterou nezakrývají panely. */
  centre(i = this.insetsGoal) {
    return { x: (i.left + this.size.w - i.right) / 2, y: (i.top + this.size.h - i.bottom) / 2 };
  }

  /** Přesun kamery; úhel se točí kratší cestou. `reframe` vycentruje záběr do volné plochy. */
  animateTo(to, ms = 520, reframe = false) {
    if (reframe) this.insetsGoal = { ...this.covered };
    if (reframe && (ms <= 0 || this.reduced.matches)) this.insets = { ...this.covered };
    const n = this.now, twoPi = Math.PI * 2;
    const theta = to.theta === undefined ? n.theta : n.theta + ((((to.theta - n.theta) % twoPi) + twoPi * 1.5) % twoPi) - Math.PI;
    const end = { target: (to.target || this.goal.target).clone(), theta, phi: clamp(to.phi ?? n.phi, PHI_MIN, PHI_MAX), dist: clamp(to.dist ?? n.dist, this.minDist, this.maxDist) };
    this.goal = end;
    if (ms <= 0 || this.reduced.matches) { this.anim = null; this.now = { ...end, target: end.target.clone() }; }
    else this.anim = { from: { ...n, target: n.target.clone() }, t: 0, ms };
    this.onChange();
  }

  /** Posune stav o dt sekund a nastaví kameru. Vrací true, dokud se něco hýbe. */
  update(dt) {
    const n = this.now, g = this.goal;
    let busy = false;
    if (this.anim) {
      const a = this.anim, f = a.from;
      a.t += dt * 1000;
      const k = ease(Math.min(1, a.t / a.ms));
      n.target.lerpVectors(f.target, g.target, k);
      n.theta = f.theta + (g.theta - f.theta) * k;
      n.phi = f.phi + (g.phi - f.phi) * k;
      n.dist = Math.exp(Math.log(f.dist) + (Math.log(g.dist) - Math.log(f.dist)) * k);
      if (a.t >= a.ms) this.anim = null;
      busy = true;
    } else {
      const k = 1 - Math.exp(-dt * this.stiffness);
      const off = Math.abs(g.theta - n.theta) + Math.abs(g.phi - n.phi) + Math.abs(g.dist / n.dist - 1) + g.target.distanceTo(n.target) / n.dist;
      if (off > 0.0008) {
        n.theta += (g.theta - n.theta) * k; n.phi += (g.phi - n.phi) * k; n.dist += (g.dist - n.dist) * k;
        n.target.lerp(g.target, k);
        busy = true;
      } else if (off > 0) { n.theta = g.theta; n.phi = g.phi; n.dist = g.dist; n.target.copy(g.target); }
    }
    const ki = 1 - Math.exp(-dt * 14);
    for (const s in this.insets) {
      const d = this.insetsGoal[s] - this.insets[s];
      if (Math.abs(d) > 0.4) { this.insets[s] += d * ki; busy = true; } else this.insets[s] = this.insetsGoal[s];
    }
    this.apply();
    return busy;
  }

  apply() {
    const n = this.now, cam = this.camera, { w, h } = this.size, { back } = this.axes(n);
    cam.position.copy(n.target).addScaledVector(back, n.dist);
    cam.lookAt(n.target);
    cam.near = Math.max(0.0015, n.dist * 0.08);
    cam.far = n.dist + 3;
    const c = this.centre(this.insets);
    cam.aspect = w / h;
    cam.setViewOffset(w, h, w / 2 - c.x, h / 2 - c.y, w, h);
    cam.updateMatrixWorld();
  }
}
