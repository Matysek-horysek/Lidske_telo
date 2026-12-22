import {
  DataTexture, Mesh, BufferGeometry, GLTFLoader, MeshoptDecoder, NearestFilter, NoColorSpace, PerspectiveCamera,
  RGBAFormat, Scene, UnsignedByteType, Vector3, WebGLRenderer,
} from '../../vendor/three/three.min.js';
import { DEFAULT_TISSUE, DRAW_ORDER, FADE_OPACITY, PICK_MIN_OPACITY, SELECT_COLOR, THIN_SYSTEMS, TISSUE_COLORS } from '../config.js';
import { bake } from './bake.js';
import { pick } from './pick.js';
import { Controls } from './controls.js';
import { createGhostMaterial, createMaterials } from './material.js';
import { distinctColor, tissueColor, toBytes } from './colors.js';

const MARKED = 200, FADED = 100;
const VIEWS = { front: 0, left: Math.PI / 2, back: Math.PI, right: -Math.PI / 2 };

/**
 * 3D prohlížeč. O datech ani rozhraní nic neví; části adresuje klíčem `<id>__<strana>`.
 *
 * Události: `tap` {key, point, double}, `render`, `change`, `contextlost`, `contextrestored`.
 * Kvíz může klepnutí převzít přes `setSelectable(fn)`.
 */
export class Viewer extends EventTarget {
  constructor(canvas) {
    super();
    this.canvas = canvas;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x000000, 0);
    this.scene = new Scene();
    this.scene.matrixWorldAutoUpdate = true;
    this.camera = new PerspectiveCamera(26, 1, 0.05, 20);
    this.up = new Vector3(0, 1, 0);
    this.systems = new Map();
    this.partsByKey = new Map();
    this.hidden = new Set();
    this.isolated = null;
    this.xray = null;
    this.selected = [];
    this.marks = new Map();
    this.ghosts = [];
    this.colorMode = 'tissue';
    this.interceptTap = null;
    this.home = true;
    this.motion = { slow: 0, low: false, last: 0 };

    this.controls = new Controls(canvas, this.camera, {
      onChange: () => this.invalidate(),
      onUserMove: () => { this.home = false; },
      onTap: (t) => this.tap(t, false),
      onDoubleTap: (t) => this.tap(t, true),
      retarget: () => this.retarget(),
    });

    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; this.emit('contextlost'); });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.emit('contextrestored'); this.invalidate(); });
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
  }

  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }

  // ---------------------------------------------------------------- vykreslování

  resize() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1;
    this.controls.size = { w, h };
    this.applyResolution();
    if (this.home) this.resetCamera(0);
    this.invalidate();
  }

  applyResolution() {
    const { w, h } = this.controls.size;
    const full = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(this.motion.low ? Math.min(1, full) : full);
    this.renderer.setSize(w, h, false);
  }

  /** Naplánuje jeden snímek; bez změny se nic nekreslí. */
  invalidate() {
    if (this.frame || this.lost) return;
    this.frame = requestAnimationFrame((t) => this.render(t));
  }

  render(t) {
    this.frame = 0;
    const gap = t - this.motion.last;
    const running = this.running;
    this.motion.last = t;
    this.running = this.controls.update(running ? Math.min(gap, 64) / 1000 : 0.016);

    // Slabší zařízení: za pohybu nižší rozlišení, v klidu zase plné.
    if (running && this.running) {
      if (gap > 42) this.motion.slow++; else if (gap < 24) this.motion.slow = Math.max(0, this.motion.slow - 1);
      if (this.motion.slow > 5 && !this.motion.low) { this.motion.low = true; this.applyResolution(); }
    } else if (!this.running && this.motion.low) { this.motion.low = false; this.motion.slow = 3; this.applyResolution(); }

    this.up.set(0, 1, 0).transformDirection(this.camera.matrixWorldInverse);
    this.renderer.render(this.scene, this.camera);
    this.emit('render');
    if (this.running) this.invalidate();
  }

  // ---------------------------------------------------------------- soustavy

  /**
   * Zapeče model soustavy do scény.
   * @param buffer obsah GLB
   * @param styleOf funkce (id) => { tissue, color }; `color` má přednost před barvou tkáně
   */
  async addSystem(id, buffer, styleOf = () => null) {
    if (this.systems.has(id)) return;
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.parseAsync(buffer, '');
    const baked = await bake(gltf.scene);
    const seen = new Set();
    gltf.scene.traverse((o) => { if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); o.material?.dispose?.(); } });

    const rows = Math.max(1, Math.ceil(baked.parts.length / 256));
    const texels = new Uint8Array(256 * rows * 4);
    const texture = new DataTexture(texels, 256, rows, RGBAFormat, UnsignedByteType);
    texture.colorSpace = NoColorSpace;
    texture.minFilter = texture.magFilter = NearestFilter;
    const materials = createMaterials(texture, this.up, FADE_OPACITY);
    const make = (material) => {
      const m = new Mesh(baked.geometry, material);
      m.position.fromArray(baked.origin);
      m.scale.setScalar(baked.extent);
      m.frustumCulled = false;
      this.scene.add(m);
      return m;
    };
    const order = new Map();
    for (const p of baked.parts) if (!order.has(p.id)) order.set(p.id, order.size);
    const sys = { id, baked, texels, texture, materials, visible: true, opacity: 1, styleOf, order, mesh: make(materials.solid), depth: make(materials.depth), fade: make(materials.fade), fadeDepth: make(materials.fadeDepth) };
    // Hloubka okolí všech soustav předem, takže z něj zůstane jen jediná vnější vrstva.
    sys.fadeDepth.renderOrder = 50;
    sys.fade.renderOrder = 51;
    this.systems.set(id, sys);
    for (const p of baked.parts) { p.system = id; this.partsByKey.set(p.key, p); }
    this.applyLayer(sys);
    this.paint(sys);
    if (this.home && this.systems.size === 1) this.resetCamera(0);
    this.emit('change');
  }

  hasSystem(id) { return this.systems.has(id); }

  setSystemVisible(id, on) {
    const s = this.systems.get(id);
    if (!s) return;
    s.visible = on;
    this.applyLayer(s);
    this.updateGhosts();
    this.emit('change');
  }

  setSystemOpacity(id, opacity) {
    const s = this.systems.get(id);
    if (!s) return;
    s.opacity = opacity;
    this.applyLayer(s);
  }

  getSystem(id) { const s = this.systems.get(id); return s ? { loaded: true, visible: s.visible, opacity: s.opacity } : { loaded: false, visible: false, opacity: 1 }; }

  applyLayer(s) {
    const clear = s.opacity < 0.995;
    s.materials.opacity.value = s.opacity;
    if (s.materials.solid.transparent !== clear) { s.materials.solid.transparent = clear; s.materials.solid.needsUpdate = true; }
    s.materials.depth.transparent = clear;
    s.mesh.visible = s.visible;
    s.depth.visible = s.visible && clear;
    s.fade.visible = s.fadeDepth.visible = s.visible && !!s.faded;
    const order = (DRAW_ORDER[s.id] || 9) * 2;
    s.depth.renderOrder = clear ? order : 0;
    s.mesh.renderOrder = clear ? order + 1 : 0;
    this.invalidate();
  }

  // ---------------------------------------------------------------- části

  /** Klíče částí, volitelně jen jedné soustavy. */
  keys(systemId) { return systemId ? (this.systems.get(systemId)?.baked.parts.map((p) => p.key) || []) : [...this.partsByKey.keys()]; }
  has(key) { return this.partsByKey.has(key); }
  part(key) { return this.partsByKey.get(key); }
  /** Strany, které v modelu existují: podmnožina ['r', 'l', 'm']. */
  sidesOf(id) { return ['r', 'l', 'm'].filter((s) => this.partsByKey.has(`${id}__${s}`)); }

  isVisible(key) {
    const p = this.partsByKey.get(key);
    return !!p && this.systems.get(p.system).visible && this.partShown(p);
  }

  partShown(p) { return !this.hidden.has(p.key) && (!this.isolated || this.isolated.has(p.key)); }

  setVisible(keys, on) {
    for (const k of keys) if (on) this.hidden.delete(k); else this.hidden.add(k);
    this.refresh();
  }

  /** Nechá zobrazené jen dané části; `null` izolaci zruší. */
  isolate(keys) { this.isolated = keys ? new Set(keys) : null; this.xray = null; this.refresh(); }

  /** Dané části nechá plné a všechno kolem zprůhlední; `null` to zruší. */
  setXray(keys) { if (!keys && !this.xray) return; this.xray = keys ? new Set(keys) : null; this.refresh(); }

  restoreAll() { this.hidden.clear(); this.isolated = null; this.xray = null; this.refresh(); }

  /** Vybrané části: barva výběru a obrys přes to, co je zakrývá. */
  select(keys) { this.selected = keys.filter((k) => this.has(k)); this.refresh(); }

  /** Obarví část libovolnou barvou (kvíz); `null` barvu zruší. */
  highlight(key, color) { if (color) this.marks.set(key, color); else this.marks.delete(key); this.refresh(); }
  clearHighlights() { this.marks.clear(); this.refresh(); }

  setColorMode(mode) { this.colorMode = mode; this.refresh(); }

  /** Když je nastavená funkce, dostane každé klepnutí ({key, point, double}) místo události `tap`. */
  setSelectable(fn) { this.interceptTap = fn; }

  refresh() {
    for (const s of this.systems.values()) this.paint(s);
    this.updateGhosts();
    this.emit('change');
  }

  /** Vybraná část je jediná na obrazovce; nechá si přirozenou barvu, aby byl vidět její reliéf. */
  get alone() { return !!this.isolated && this.isolated.size === this.selected.length && this.selected.every((k) => this.isolated.has(k)); }

  /** Přepíše stavovou texturu: RGB = barva, A = 0 skryto / 200 zvýrazněno / 255 běžně. */
  paint(s) {
    const selected = new Set(this.selected), alone = this.alone;
    s.natural ||= [];
    for (const p of s.baked.parts) {
      let mark = 255, rgb;
      if (this.marks.has(p.key)) { rgb = toBytes(this.marks.get(p.key)); mark = MARKED; }
      else if (selected.has(p.key) && !alone) { rgb = toBytes(SELECT_COLOR); mark = MARKED; }
      else if (this.colorMode === 'distinct') rgb = distinctColor(s.order.get(p.id));
      else rgb = s.natural[p.index] ||= this.naturalColor(s, p.id);
      if (alone && selected.has(p.key)) mark = MARKED;   // plně krytá i v průhledné soustavě
      if (this.xray && !this.xray.has(p.key) && !this.marks.has(p.key)) mark = FADED;
      s.texels.set([rgb[0], rgb[1], rgb[2], this.partShown(p) ? mark : 0], p.index * 4);
    }
    s.texture.needsUpdate = true;
    s.faded = !!this.xray;
    s.fade.visible = s.fadeDepth.visible = s.visible && s.faded;
    this.invalidate();
  }

  naturalColor(s, id) {
    const { tissue, color } = s.styleOf(id) || {};
    const kind = TISSUE_COLORS[tissue] ? tissue : DEFAULT_TISSUE[s.id];
    return color ? toBytes(color) : tissueColor(TISSUE_COLORS[kind] || '#cccccc', id, kind);
  }

  updateGhosts() {
    for (const g of this.ghosts) { this.scene.remove(g); g.material.dispose(); }
    this.ghosts = [];
    for (const key of new Set([...(this.alone ? [] : this.selected), ...this.marks.keys()])) {
      if (!this.isVisible(key) || this.xray?.has(key)) continue;
      const p = this.part(key), s = this.systems.get(p.system);
      const g = new BufferGeometry();
      for (const n of ['position', 'normal', 'partIndex']) g.setAttribute(n, s.baked.geometry.getAttribute(n));
      g.setIndex(s.baked.geometry.index);
      g.setDrawRange(p.iStart, p.iCount);
      const m = new Mesh(g, createGhostMaterial(s.texture, this.up, this.marks.get(key) || SELECT_COLOR));
      m.position.copy(s.mesh.position); m.scale.copy(s.mesh.scale);
      m.frustumCulled = false;
      m.renderOrder = 100;
      this.scene.add(m);
      this.ghosts.push(m);
    }
    this.invalidate();
  }

  // ---------------------------------------------------------------- výběr klepnutím

  ray(x, y) {
    const { w, h } = this.controls.size;
    const o = this.camera.position;
    const d = new Vector3((x / w) * 2 - 1, 1 - (y / h) * 2, 0.5).unproject(this.camera).sub(o).normalize();
    return [o.toArray(), d.toArray()];
  }

  /** @param only volitelný filtr částí */
  pickable(only) {
    return [...this.systems.values()].filter((s) => s.visible && s.opacity >= PICK_MIN_OPACITY)
      .map((s) => ({ baked: s.baked, isVisible: (p) => this.partShown(p) && (!only || only(p)) }));
  }

  /**
   * Část pod bodem plátna. U dotyku zkusí i okolí, aby šly trefit tenké části;
   * cévy a nervy mají v těsném okolí prstu přednost před kostí nebo svalem za nimi.
   */
  pickAt(x, y, touch = false) {
    this.controls.apply();
    // Zprůhledněné okolí jde vybrat, jen když pod prstem není nic plného.
    if (this.xray) { const hit = this.search(this.pickable((p) => this.xray.has(p.key)), x, y, touch); if (hit) return hit; }
    const list = this.pickable(), hit = this.search(list, x, y, touch);
    if (!touch || !hit || THIN_SYSTEMS.has(hit.part.system)) return hit;
    const thin = list.filter((s) => THIN_SYSTEMS.has(s.baked.parts[0]?.system));
    const near = thin.length ? this.ring(thin, x, y, 6) : null;
    return near && near.distance < hit.distance + 0.002 ? near : hit;
  }

  cast(list, x, y) { const [o, d] = this.ray(x, y); return pick(list, o, d, this.camera.near); }

  ring(list, x, y, r) {
    let best = null;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4, h = this.cast(list, x + Math.cos(a) * r, y + Math.sin(a) * r);
      if (h && (!best || h.distance < best.distance)) best = h;
    }
    return best;
  }

  search(list, x, y, touch) {
    let hit = this.cast(list, x, y);
    for (const r of touch ? [7, 13] : [4]) hit ||= this.ring(list, x, y, r);
    return hit;
  }

  tap({ x, y, touch }, double) {
    const hit = this.pickAt(x, y, touch);
    const detail = { key: hit?.part.key || null, point: hit?.point || null, double };
    if (this.interceptTap) this.interceptTap(detail); else this.emit('tap', detail);
  }

  /** Střed otáčení přenese na povrch uprostřed obrazu, ať se detail netočí mimo záběr. */
  retarget() {
    const c = this.controls;
    if (c.goal.dist > 1.1) return;
    const m = c.centre(), hit = this.pickAt(m.x, m.y);
    if (!hit) return;
    const { back } = c.axes(c.now);
    const depth = c.now.dist - new Vector3(...hit.point).sub(this.camera.position).dot(back.clone().negate()) - Math.min(0.03, c.now.dist * 0.1);
    c.now.target.addScaledVector(back, depth);
    c.now.dist = Math.max(c.minDist, c.now.dist - depth);
    c.goal = { ...c.now, target: c.now.target.clone() };
  }

  // ---------------------------------------------------------------- kamera

  /** Okraje plátna zakryté panely (px). Záběr se podle nich vycentruje až při dalším `focus` nebo `resetCamera`. */
  setInsets(insets, reframe = false) { this.controls.covered = { ...insets }; if (this.home && reframe) this.resetCamera(0); }

  /** Vycentruje záběr do právě volné plochy (po otočení telefonu). */
  reframe() { this.controls.insetsGoal = { ...this.controls.covered }; if (this.home) this.resetCamera(0); this.invalidate(); }

  boxOf(parts) {
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (const p of parts) for (let a = 0; a < 3; a++) { min[a] = Math.min(min[a], p.min[a]); max[a] = Math.max(max[a], p.max[a]); }
    return { min, max, center: new Vector3(...min.map((m, a) => (m + max[a]) / 2)), size: max.map((m, a) => m - min[a]) };
  }

  /** Vzdálenost, ze které se kvádr vejde do volné plochy při daném úhlu. */
  fit(box, theta, phi, margin) {
    const c = this.controls, i = c.covered, { w, h } = c.size;
    const freeW = Math.max(80, w - i.left - i.right), freeH = Math.max(80, h - i.top - i.bottom);
    const s = box.size, sin = Math.abs(Math.sin(theta)), cos = Math.abs(Math.cos(theta)), sp = Math.abs(Math.sin(phi)), cp = Math.abs(Math.cos(phi));
    const flat = s[0] * sin + s[2] * cos;
    const wide = s[0] * cos + s[2] * sin, tall = s[1] * sp + flat * cp, deep = s[1] * cp + flat * sp;
    const k = 2 * Math.tan((this.camera.fov * Math.PI) / 360);
    return Math.max((tall * h) / (k * freeH), (wide * h) / (k * freeW)) * margin + deep / 2;
  }

  /** Celé tělo podle kostry, ať se záběr nemění s tím, co je zrovna zapnuté. */
  bodyBox() {
    const base = this.systems.get('skeletal') || [...this.systems.values()][0];
    return base ? (base.box ||= this.boxOf(base.baked.parts)) : { center: new Vector3(0, 0.85, 0), size: [0.6, 1.75, 0.3] };
  }

  /** Celé tělo zepředu. */
  resetCamera(ms = 600) {
    const box = this.bodyBox();
    this.controls.animateTo({ target: box.center, theta: 0, phi: Math.PI / 2, dist: this.fit(box, 0, Math.PI / 2, 1.04) }, ms, true);
    this.home = true;
  }

  /** Pohled 'front' | 'back' | 'left' | 'right'; střed a přiblížení zůstanou. */
  view(name) {
    this.controls.animateTo({ theta: VIEWS[name], phi: Math.PI / 2 }, 600);
    this.home = name === 'front' && this.home;
  }

  /**
   * Přiblíží kameru na části.
   * @param opts.orient natočí model tak, aby na část bylo vidět; zcela zakrytou ukáže z větší dálky
   * @param opts.reveal když je část i tak většinou zakrytá, zprůhlední okolí
   * @param opts.margin kolik místa nechat kolem (1 = těsně)
   */
  focus(keys, { orient = false, reveal = false, margin = 1.75, theta: wanted, ms = 650 } = {}) {
    const parts = keys.map((k) => this.part(k)).filter(Boolean);
    if (!parts.length) return;
    const c = this.controls, box = this.boxOf(parts);
    let theta = wanted ?? c.goal.theta, phi = wanted === undefined ? c.goal.phi : Math.PI / 2;
    let buried = false;
    if (orient) {
      const best = this.bestAngle(parts, theta, phi);
      theta = best.theta; phi = best.phi; buried = best.seen === 0;
      if (reveal && !this.isolated) this.setXray(best.seen < 0.45 ? keys : null);
    }
    const alone = this.isolated && keys.every((k) => this.isolated.has(k)) && this.isolated.size === keys.length;
    const dist = Math.max(this.fit(box, theta, phi, alone ? 1.3 : margin), alone ? 0.03 : buried ? 0.42 : 0.2);
    c.animateTo({ target: box.center, theta, phi, dist }, ms, true);
    this.home = false;
  }

  /** Vyzkouší několik směrů a vybere ten, ze kterého je z části nejvíc vidět. */
  bestAngle(parts, theta, phi) {
    const list = this.pickable(), samples = [];
    for (const p of parts) {
      const v = this.systems.get(p.system).baked;
      for (let i = 0; i < 9; i++) {
        const k = (p.vStart + Math.floor(((i + 0.5) / 9) * p.vCount)) * 4;
        samples.push([0, 1, 2].map((a) => v.origin[a] + v.packed[k + a] * v.step));
      }
    }
    const wanted = new Set(parts);
    const tries = [[theta, phi], ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => [(i * Math.PI) / 4, Math.PI / 2]), [0, 2.4], [Math.PI, 0.7]];
    let best = { theta, phi, score: -Infinity, seen: 0 };
    tries.forEach(([t, f], n) => {
      const back = this.controls.axes({ theta: t, phi: f }).back.toArray(), dir = back.map((x) => -x);
      let seen = 0, depth = 0;
      for (const s of samples) {
        const hit = pick(list, s.map((x, a) => x + back[a] * 2.5), dir);
        if (hit && wanted.has(hit.part)) seen++;
        else if (hit) depth += Math.max(0, 2.5 - hit.distance);
      }
      // Přednost má současný úhel, pak hlavní směry; šikmé jen když je to výrazně lepší.
      // Úplně zakrytá část: směr, ze kterého je nejblíž povrchu.
      const score = (seen ? seen / samples.length : -1 - (5 * depth) / samples.length) + (n === 0 ? 0.2 : n === 1 ? 0.12 : n % 2 && n < 9 ? 0.06 : 0);
      if (score > best.score + 1e-6) best = { theta: t, phi: f, score, seen: seen / samples.length };
    });
    return best;
  }

  /** Když části nejsou ve volné ploše, posune na ně záběr beze změny úhlu. */
  ensureVisible(keys, point) {
    const parts = keys.map((k) => this.part(k)).filter(Boolean);
    if (!parts.length) return;
    const c = this.controls, i = c.covered, { w, h } = c.size, box = this.boxOf(parts);
    const at = point ? new Vector3(...point) : box.center;
    const { right, up, back } = c.axes(c.goal);
    const rel = at.clone().sub(c.goal.target), depth = c.goal.dist - rel.dot(back), m = c.centre();
    const px = c.perPixel(Math.max(depth, 0.01));
    const x = m.x + rel.dot(right) / px, y = m.y - rel.dot(up) / px;
    const shift = (v, from, to) => { const pad = Math.min(34, (to - from) / 2.5); return Math.max(from + pad - v, 0) - Math.max(v - (to - pad), 0); };
    const dx = shift(x, i.left, w - i.right), dy = shift(y, i.top, h - i.bottom);
    if (!dx && !dy) return;
    const target = c.goal.target.clone().addScaledVector(right, -dx * px).addScaledVector(up, dy * px);
    c.animateTo({ target, theta: c.goal.theta, phi: c.goal.phi, dist: c.goal.dist }, 420);
    this.home = false;
  }

  /** Poloha bodu světa na plátně v px; `behind`, když je za kamerou. */
  project(point) {
    const v = new Vector3(...point).project(this.camera), { w, h } = this.controls.size;
    return { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h, behind: v.z > 1 };
  }
}
