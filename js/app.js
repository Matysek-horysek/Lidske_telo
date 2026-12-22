import { COVERS, PRESETS, START_SYSTEM } from './config.js';
import { AtlasData, download, nameOf } from './data.js';
import { Quiz } from './quiz.js';
import { Router } from './router.js';
import { Viewer } from './viewer/viewer.js';
import { $, el } from './ui/dom.js';
import { Card } from './ui/card.js';
import { SearchBox } from './ui/searchbox.js';
import { Sheet } from './ui/sheet.js';
import { SystemsPanel } from './ui/systems.js';

const WIDE = matchMedia('(min-width: 1200px) and (min-height: 501px)');
const SHORT = matchMedia('(max-height: 500px) and (orientation: landscape)');
const isSheet = () => !WIDE.matches && !SHORT.matches;
const keyOf = (id, side) => `${id}__${side}`;

const data = new AtlasData();
let viewer, card, cardSheet, systemsSheet, systems, search, router, quiz;
let selection = null;          // { id, sides: ['l'] }
let anchor = null;             // bod v modelu, ke kterému vede čára z karty
const undoStack = [];          // skryté části po krocích
const loading = new Map();     // soustava -> Promise
const wanted = new Set();      // soustavy, které mají být zapnuté

// -------------------------------------------------------------------- hlášení

let toastTimer;
function toast(text) {
  const t = $('#toast');
  t.textContent = text;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 2800);
}

function fail(title, text, retry) {
  $('#loading').hidden = true;
  $('#error-title').textContent = title;
  $('#error-text').textContent = text;
  $('#error-retry').onclick = () => { $('#error').hidden = true; retry(); };
  $('#error').hidden = false;
}

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* soukromý režim */ } },
};

// -------------------------------------------------------------------- soustavy

async function loadSystem(id, onProgress) {
  if (viewer.hasSystem(id)) return;
  if (!loading.has(id)) {
    const m = data.manifest[id];
    loading.set(id, (async () => {
      const [buffer] = await Promise.all([download(m.file, m.bytes, onProgress), data.loadParts(id)]);
      await viewer.addSystem(id, buffer, (part) => data.entry(part));
      for (const k of viewer.keys(id)) { const p = viewer.part(k); data.entryOrStub(p.id, id, p.side); }
    })().finally(() => loading.delete(id)));
  }
  await loading.get(id);
}

async function setSystem(id, on) {
  if (!on) {
    wanted.delete(id);
    viewer.setSystemVisible(id, false);
    systems.set(id, { on: false });
    if (selection && data.entry(selection.id)?.system === id) closeCard();
    offerUncover();
    return true;
  }
  wanted.add(id);
  if (viewer.isolated && !viewer.getSystem(id).visible) viewer.isolate(null);
  if (!viewer.hasSystem(id)) {
    systems.set(id, { on: true, progress: 0 });
    try {
      await loadSystem(id, (p) => systems.set(id, { on: wanted.has(id), progress: p }));
    } catch (e) {
      console.error(e);
      wanted.delete(id);
      systems.set(id, { on: false, failed: true });
      toast(`${data.system(id).cs}: načtení se nepovedlo. Zkontroluj připojení a zapni ji znovu.`);
      return false;
    }
  }
  const show = wanted.has(id);
  viewer.setSystemVisible(id, show);
  systems.set(id, { on: show });
  offerUncover();
  return show;
}

function setOpacity(id, opacity) {
  viewer.setSystemOpacity(id, opacity);
  systems.show(id, opacity);
  offerUncover();
}

/** Plné soustavy, které zakrývají soustavu `id`. */
const covering = (id) => Object.keys(COVERS).filter((c) => COVERS[c].includes(id) && viewer.getSystem(c).visible && viewer.getSystem(c).opacity > 0.5);

function offerUncover() {
  for (const s of data.systems) systems.setCovered(s.id, viewer.getSystem(s.id).visible ? covering(s.id).map((c) => data.system(c).short) : []);
}

/** Zapne přesně dané soustavy s daným krytím; ostatní vypne. Vrací false, když se některá nenačte. */
async function showSystems(wantedOpacity) {
  for (const s of data.systems) {
    const o = wantedOpacity[s.id];
    if (!o && viewer.getSystem(s.id).visible) await setSystem(s.id, false);
  }
  const done = await Promise.all(Object.entries(wantedOpacity).map(async ([id, o]) => {
    if (!viewer.getSystem(id).visible && !(await setSystem(id, true))) return false;
    if (viewer.getSystem(id).opacity !== o) setOpacity(id, o);
    return true;
  }));
  return done.every(Boolean);
}

/** Klíče částí skupiny; bez popisů dat prázdné. */
const groupKeys = (system, group) => data.parts({ system, group }).flatMap((e) => viewer.sidesOf(e.id).map((s) => keyOf(e.id, s)));

async function applyPreset(p) {
  closeSystems();
  if (selection) closeCard();
  restoreAll();
  await showSystems(p.systems);
  const keys = p.focus ? groupKeys(p.main, p.focus) : [];
  if (keys.length) viewer.focus(keys, { theta: p.theta, margin: 1.25 }); else viewer.resetCamera();
}

/** Stav zobrazení, ke kterému se vrátí ukončený kvíz. */
function snapshot() {
  const g = viewer.controls.goal;
  return {
    systems: Object.fromEntries(data.systems.filter((s) => viewer.getSystem(s.id).visible).map((s) => [s.id, viewer.getSystem(s.id).opacity])),
    hidden: [...viewer.hidden], isolated: viewer.isolated && [...viewer.isolated], undo: [...undoStack], home: viewer.home,
    camera: { target: g.target.clone(), theta: g.theta, phi: g.phi, dist: g.dist },
  };
}

async function restore(s) {
  restoreAll();
  await showSystems(s.systems);
  undoStack.push(...s.undo);
  if (s.hidden.length) viewer.setVisible(s.hidden, false);
  if (s.isolated) viewer.isolate(s.isolated);
  if (s.home) viewer.resetCamera(); else viewer.controls.animateTo(s.camera, 500, true);
}

// -------------------------------------------------------------------- výběr

const selectedKeys = () => (selection ? selection.sides.map((s) => keyOf(selection.id, s)) : []);

/**
 * Vybere část a otevře kartu.
 * @param sides strany k výběru; neplatné se nahradí první existující
 */
function select(id, sides, { point = null, focus = false, push = true } = {}) {
  const real = viewer.sidesOf(id);
  if (!real.length) return;
  sides = (sides || []).filter((s) => real.includes(s));
  if (!sides.length) sides = [real[0]];
  selection = { id, sides };
  const keys = selectedKeys();
  // Vybraná část musí být vidět, i když byla skrytá nebo mimo izolaci.
  if (viewer.isolated && !keys.every((k) => viewer.isolated.has(k))) viewer.isolate(null);
  if (keys.some((k) => viewer.hidden.has(k))) viewer.setVisible(keys, true);
  viewer.select(keys);
  if (point) viewer.setXray(null); else if (viewer.xray && !focus) viewer.setXray(keys);
  anchor = point || viewer.part(keys[0]).anchor;
  const entry = data.entry(id);
  card.show(entry, real, sides);
  if (push) router.part(id, sides.length > 1 ? 'obe' : sides[0] === 'm' ? null : sides[0]);
  if (systemsSheet.open && !WIDE.matches) systemsSheet.set('closed');
  document.body.classList.add('has-card');
  cardSheet.set(!isSheet() || (cardSheet.state === 'full' && !focus) ? 'full' : 'peek');
  document.title = `${nameOf(entry)} | Atlas lidského těla`;
  hideHint();
  if (focus) viewer.focus(keys, { orient: true, reveal: true });
  else viewer.ensureVisible(keys, point);
}

function clearSelection() {
  selection = null; anchor = null;
  viewer.select([]);
  viewer.setXray(null);
  cardSheet.set('closed');
  document.body.classList.remove('has-card');
  document.title = 'Atlas lidského těla';
}

function closeCard() { clearSelection(); router.clearPart(); }

/** Bližší strana ke kameře; při pohledu přímo zepředu nebo zezadu pravá. */
function nearerSide(id) {
  const real = viewer.sidesOf(id);
  if (real.length < 2) return real;
  const cam = viewer.camera.position.x;
  return [cam > 0.6 && real.includes('l') ? 'l' : 'r'];
}

async function openPart(id, sides, opts) {
  const entry = data.entry(id);
  if (!entry) return;
  if (!viewer.getSystem(entry.system).visible && !(await setSystem(entry.system, true))) return;
  if (!viewer.sidesOf(id).length) { toast('Tahle část v modelu zatím chybí.'); return; }
  select(id, sides || nearerSide(id), { focus: true, ...opts });
}

function hideSelected() {
  if (!selection) return;
  const keys = selectedKeys();
  undoStack.push(keys);
  if (viewer.isolated && keys.every((k) => viewer.isolated.has(k)) && viewer.isolated.size === keys.length) viewer.isolate(null);
  viewer.setVisible(keys, false);
  closeCard();
}

const isIsolated = () => !!selection && !!viewer.isolated && viewer.isolated.size === selection.sides.length && selectedKeys().every((k) => viewer.isolated.has(k));

function toggleIsolate() {
  if (isIsolated()) { viewer.isolate(null); return; }
  if (!selection) { if (viewer.isolated) viewer.isolate(null); return; }
  viewer.isolate(selectedKeys());
  viewer.focus(selectedKeys());
}

function undoHide() {
  let keys;
  do keys = undoStack.pop(); while (keys && !keys.some((k) => viewer.hidden.has(k)));
  if (keys) viewer.setVisible(keys, true);
}

function restoreAll() { undoStack.length = 0; viewer.restoreAll(); }

/** Štítek se stavem: co je skryté nebo izolované a jak to vrátit. */
function renderState() {
  if (quiz?.active) return;
  const box = $('#state'), chips = [];
  if (viewer.isolated) {
    const ids = [...new Set([...viewer.isolated].map((k) => viewer.part(k)?.id))];
    chips.push(el('div', { class: 'chip' }, el('span', { text: `Izolováno: ${nameOf(data.entry(ids[0])).toLocaleLowerCase('cs')}` }), el('button', { type: 'button', text: 'Zrušit', onclick: () => viewer.isolate(null) })));
  }
  if (viewer.xray) chips.push(el('div', { class: 'chip' }, el('span', { text: 'Okolí je průhledné' }), el('button', { type: 'button', text: 'Zrušit', onclick: () => viewer.setXray(null) })));
  if (viewer.hidden.size) {
    chips.push(el('div', { class: 'chip' }, el('span', { text: `Skryto: ${viewer.hidden.size}` }),
      el('button', { type: 'button', text: 'Zpět', 'aria-label': 'Vrátit naposledy skrytou část', onclick: undoHide }),
      el('button', { type: 'button', text: 'Vrátit vše', onclick: restoreAll })));
  }
  box.replaceChildren(...chips);
  card.setIsolated(isIsolated());
}

// -------------------------------------------------------------------- rozvržení

function layout() {
  if (!cardSheet || !systemsSheet || !viewer) return;
  const h = innerHeight;
  document.body.dataset.layout = WIDE.matches ? 'wide' : SHORT.matches ? 'short' : 'sheet';
  if (WIDE.matches && systemsSheet.state !== 'full') { systemsSheet.set('full'); return; }
  if (quiz?.active) { quiz.arrange(); return; }
  const covered = Math.max(cardSheet.covered(), systemsSheet.covered());
  document.documentElement.style.setProperty('--covered', `${covered}px`);
  document.body.classList.toggle('tall-sheet', isSheet() && covered > h * 0.52);
  document.body.classList.toggle('systems-open', systemsSheet.open && !WIDE.matches);
  const wideOf = (s, root) => (s.open && !isSheet() ? root.offsetWidth : 0);
  const insets = {
    top: isSheet() ? 64 : SHORT.matches ? 8 : 16,
    bottom: isSheet() ? Math.max(18, Math.min(covered + 6, h - 150)) : WIDE.matches ? 84 : 8,
    left: wideOf(systemsSheet, systemsSheet.root),
    right: wideOf(cardSheet, cardSheet.root),
  };
  const key = `${insets.left}/${insets.right}`, moved = layout.key !== undefined && layout.key !== key;
  viewer.setInsets(insets, layout.key === undefined);
  // Celé tělo se u bočních panelů znovu vystředí, aby ho karta nezakryla.
  if (moved && viewer.home && !isSheet()) viewer.resetCamera(350);
  layout.key = key;
}

function openSystems() {
  if (systemsSheet.open) { closeSystems(); return; }
  if (selection) cardSheet.set('closed');
  router.openLayer('systems');
  systemsSheet.set('full');
}

/** @param back zavřel uživatel, takže se vrátí i krok v historii */
function closeSystems(back = true) {
  if (WIDE.matches || !systemsSheet.open) return;
  systemsSheet.set('closed');
  if (back) router.closeLayer('systems');
  if (selection) cardSheet.set('peek');
}

// Vodicí čára jako v tištěném atlasu: od části k jejímu názvu na kartě.
function drawLeader() {
  const svg = $('#leader');
  const p = selection && anchor && cardSheet.open ? viewer.project(anchor) : null;
  if (!p || p.behind || document.body.classList.contains('tall-sheet')) { svg.classList.remove('on'); return; }
  let x, y, bend;
  if (isSheet()) {
    const top = innerHeight - cardSheet.covered();
    x = Math.max(28, cardSheet.root.getBoundingClientRect().left + 28); y = top; bend = [x, Math.min(top - 14, p.y + Math.abs(p.x - x) * 0.55)];
    if (p.y > top - 6 || p.y < 60) { svg.classList.remove('on'); return; }
  } else {
    const r = $('#card-title').getBoundingClientRect();
    x = cardSheet.root.getBoundingClientRect().left; y = r.top + 18; bend = [Math.max(p.x + 8, x - 46), y];
    if (p.x > x - 8 || p.y < 4 || p.y > innerHeight - 4) { svg.classList.remove('on'); return; }
  }
  const d = `${p.x.toFixed(1)},${p.y.toFixed(1)} ${bend[0].toFixed(1)},${bend[1].toFixed(1)} ${x.toFixed(1)},${y.toFixed(1)}`;
  for (const line of svg.querySelectorAll('polyline')) line.setAttribute('points', d);
  const dot = svg.querySelector('circle');
  dot.setAttribute('cx', p.x); dot.setAttribute('cy', p.y);
  svg.classList.add('on');
}

function hideHint() {
  const h = $('#hint');
  if (h.hidden) return;
  h.hidden = true;
  store.set('atlas-hint', '1');
}

// -------------------------------------------------------------------- ovládací prvky

function toggleViews(open) {
  const box = $('#views');
  const on = open ?? !box.classList.contains('open');
  box.classList.toggle('open', on);
  $('#btn-view').setAttribute('aria-expanded', String(on));
}

function toggleMenu(open) {
  const m = $('#menu'), on = open ?? m.hidden;
  m.hidden = !on;
  $('#btn-menu').setAttribute('aria-expanded', String(on));
}

function toggleColors() {
  const on = viewer.colorMode !== 'distinct';
  viewer.setColorMode(on ? 'distinct' : 'tissue');
  $('#btn-colors').setAttribute('aria-pressed', String(on));
}

async function share() {
  const url = selection ? router.link(selection.id, selection.sides.length > 1 ? 'obe' : selection.sides[0] === 'm' ? null : selection.sides[0]) : location.origin + location.pathname;
  try { await navigator.clipboard.writeText(url); toast('Odkaz je zkopírovaný.'); }
  catch { prompt('Zkopíruj odkaz:', url); }
}

function openDialog(id) { toggleMenu(false); $(id).showModal(); }

function resetView() {
  viewer.resetCamera();
  toggleViews(false);
}

function bindControls() {
  $('#btn-systems').addEventListener('click', openSystems);
  $('#systems-close').addEventListener('click', () => closeSystems());
  $('#btn-view').addEventListener('click', () => toggleViews());
  for (const b of document.querySelectorAll('#views button')) b.addEventListener('click', () => { viewer.view(b.dataset.view); toggleViews(false); });
  $('#btn-colors').addEventListener('click', toggleColors);
  $('#btn-reset').addEventListener('click', resetView);
  $('#btn-menu').addEventListener('click', () => toggleMenu());
  $('#menu-share').addEventListener('click', () => { toggleMenu(false); share(); });
  $('#menu-help').addEventListener('click', () => openDialog('#help'));
  $('#menu-about').addEventListener('click', () => openDialog('#about'));
  $('#credit').addEventListener('click', () => openDialog('#about'));
  $('#hint-close').addEventListener('click', hideHint);
  for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('#menu, #btn-menu')) toggleMenu(false);
    if (!e.target.closest('#views, #btn-view')) toggleViews(false);
  });
  document.addEventListener('keydown', keys);
  for (const q of [WIDE, SHORT]) q.addEventListener('change', relayout);
  addEventListener('resize', layout);
  addEventListener('scroll', () => { if (scrollX || scrollY) scrollTo(0, 0); });   // starší prohlížeče bez overflow: clip
}

/** Přechod mezi mobilem na výšku, na šířku a počítačem. */
function relayout() {
  if (!WIDE.matches && systemsSheet.open) systemsSheet.set('closed');
  if (WIDE.matches) systemsSheet.set('full');
  if (selection) cardSheet.set(isSheet() ? 'peek' : 'full'); else cardSheet.apply();
  layout();
  viewer.reframe();
  if (selection) viewer.ensureVisible(selectedKeys(), anchor);
}

function keys(e) {
  if (quiz?.active) { quiz.key(e); return; }
  if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
  if (e.key === 'Escape') {
    if (!$('#menu').hidden) toggleMenu(false);
    else if ($('#views').classList.contains('open')) toggleViews(false);
    else if (systemsSheet.open && !WIDE.matches) closeSystems();
    else if (selection) closeCard();
    else if (viewer.isolated) viewer.isolate(null);
    return;
  }
  if (e.target.closest('input:not([type=range]):not([type=checkbox])')) return;
  const k = e.key.toLowerCase();
  if (k === '/') { e.preventDefault(); $('#search').focus(); }
  else if (k === 'h') hideSelected();
  else if (k === 'i') toggleIsolate();
  else if (k === 'f' && selection) viewer.focus(selectedKeys());
  else if (k === 'z') undoHide();
  else if (e.target === viewer.canvas) {
    const c = viewer.controls, step = { arrowleft: [-60, 0], arrowright: [60, 0], arrowup: [0, -60], arrowdown: [0, 60] }[k];
    if (step) { e.preventDefault(); c.anim = null; c.rotate(...step); }
    else if (k === '+' || k === '-') { const m = c.centre(); c.anim = null; c.zoomAt(k === '+' ? 0.8 : 1.25, m.x, m.y); }
    else return;
    viewer.home = false;
    viewer.invalidate();
  }
}

// -------------------------------------------------------------------- start

function fromRoute(route) {
  if (!viewer.hasSystem(START_SYSTEM)) return;
  if (!route) { if (selection) clearSelection(); return; }
  const sides = route.side === 'obe' ? ['r', 'l'] : route.side ? [route.side] : null;
  if (selection?.id === route.id && (!sides || sides.join() === selection.sides.join())) return;
  const go = () => openPart(route.id, sides, { push: false });
  if (data.entry(route.id)) go();
  else data.loadAllParts().then(() => { if (data.entry(route.id)) go(); else toast('Část z odkazu v atlasu není.'); });
}

function createViewer() {
  viewer = new Viewer($('#stage'));
  viewer.addEventListener('tap', ({ detail }) => {
    hideHint();
    // Druhé klepnutí patří části vybrané prvním, i když se mezitím záběr posunul.
    if (detail.double && selection) { viewer.focus(selectedKeys()); return; }
    if (!detail.key) { if (selection && !detail.double) closeCard(); return; }
    const p = viewer.part(detail.key);
    const same = selection?.id === p.id && selection.sides.includes(p.side);
    if (!same) select(p.id, [p.side], { point: detail.point });
    else if (systemsSheet.open) closeSystems();
    if (detail.double) viewer.focus(selectedKeys());
  });
  viewer.addEventListener('render', drawLeader);
  viewer.addEventListener('change', renderState);
  let lostTimer;
  viewer.addEventListener('contextlost', () => {
    lostTimer = setTimeout(() => fail('Zobrazení se přerušilo', 'Telefon nebo prohlížeč uvolnil paměť grafiky. Načti atlas znovu.', () => location.reload()), 2500);
  });
  viewer.addEventListener('contextrestored', () => { clearTimeout(lostTimer); $('#error').hidden = true; });
}

async function boot() {
  $('#loading').hidden = false;
  const bar = $('#loading-bar');
  const progress = (p) => { bar.style.setProperty('--p', p); bar.setAttribute('aria-valuenow', Math.round(p * 100)); };
  try {
    if (!data.systems.length) await data.init();
  } catch (e) {
    console.error(e);
    fail('Atlas se nenačetl', 'Zkontroluj připojení k internetu a zkus to znovu.', boot);
    return;
  }
  if (!systems) buildUi();
  wanted.add(START_SYSTEM);
  try {
    await loadSystem(START_SYSTEM, progress);
  } catch (e) {
    console.error(e);
    fail('Model kostry se nenačetl', 'Zkontroluj připojení k internetu a zkus to znovu.', boot);
    return;
  }
  systems.set(START_SYSTEM, { on: true });
  $('#loading').hidden = true;
  const route = router.read();
  if (route) fromRoute(route);
  else if (!store.get('atlas-hint')) $('#hint').hidden = false;
}

function buildUi() {
  router = new Router({
    onPart: fromRoute,
    onLayers: (layer) => {
      if (layer !== 'search') search.close();
      if (layer !== 'systems') closeSystems(false);
      if (layer !== 'quiz') quiz.leave();
    },
  });
  card = new Card($('#card'), data, {
    close: closeCard, hide: hideSelected, isolate: toggleIsolate, share,
    focus: () => { if (isSheet() && cardSheet.state === 'full') cardSheet.set('peek'); viewer.focus(selectedKeys(), { orient: true, reveal: true }); },
    side: (s) => select(selection.id, s === 'both' ? ['r', 'l'] : [s]),
  });
  const changed = () => { layout(); viewer.invalidate(); };
  let lastState = 'closed';
  cardSheet = new Sheet($('#card'), {
    peek: true, isSheet, onClose: closeCard,
    onChange: () => {
      changed();
      if (cardSheet && cardSheet.state !== lastState) {
        const grew = cardSheet.state === 'full' && lastState === 'peek';
        lastState = cardSheet.state;
        if (grew && selection) viewer.ensureVisible(selectedKeys(), anchor);
      }
    },
  });
  systemsSheet = new Sheet($('#systems'), { isSheet, onChange: changed, onClose: () => { router.closeLayer('systems'); if (selection) cardSheet.set('peek'); } });
  systems = new SystemsPanel($('#systems-list'), data, { 
    presets: PRESETS, onPreset: applyPreset, onToggle: setSystem, onOpacity: setOpacity,
    onUncover: (id) => { for (const c of covering(id)) setOpacity(c, 0.2); },
  });
  search = new SearchBox(data, {
    exists: (e) => !viewer.hasSystem(e.system) || viewer.sidesOf(e.id).length > 0,
    onOpen: () => { if (!WIDE.matches) { closeSystems(false); router.openLayer('search'); } },
    onClose: (user) => { if (user) router.closeLayer('search'); },
    onPick: (e) => openPart(e.id),
  });
  quiz = new Quiz({
    data, viewer, toast, store, openPart, showSystems, snapshot, restore,
    prepare: () => { closeSystems(false); search.close(); if (selection) closeCard(); restoreAll(); $('#state').replaceChildren(); router.openLayer('quiz'); },
    finish: (back) => { if (back) router.closeLayer('quiz'); layout(); viewer.reframe(); renderState(); },
  });
  $('#btn-quiz').addEventListener('click', () => quiz.open());
  bindControls();
  if (WIDE.matches) systemsSheet.set('full');
  layout();
  document.body.classList.add('ready');
}

try {
  createViewer();
  boot();
} catch (e) {
  console.error(e);
  fail('3D zobrazení tu nefunguje', 'Prohlížeč nepodporuje WebGL 2 nebo ho má vypnuté. Zkus aktuální Chrome, Firefox nebo Safari.', () => location.reload());
}

/** Rozhraní pro další moduly (kvíz). */
export const atlas = { data, get viewer() { return viewer; }, get quiz() { return quiz; }, openPart, closeCard, setSystem, showSystems, restoreAll, toast };
