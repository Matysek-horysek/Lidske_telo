import { QUIZ_STAGE, SELECT_COLOR, WRONG_COLOR } from './config.js';
import { capital, nameOf } from './data.js';
import { fold } from './search.js';
import { el, fill, icon } from './ui/dom.js';

const SETTINGS = 'atlas-kviz', WEAK = 'atlas-kviz-chyby';
const TYPES = [['find', 'Najdi na modelu'], ['name', 'Jak se to jmenuje?'], ['both', 'Obojí']];
const LANGS = [['cs', 'Česky'], ['la', 'Latinsky'], ['both', 'Obojí']];
const COUNTS = [['10', '10'], ['20', '20'], ['all', 'Vše']];

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Skupina přepínačů, ze kterých platí jeden. */
function radios(name, legend, items, value, onchange) {
  return el('fieldset', {}, el('legend', { text: legend }), el('div', { class: 'choice' }, items.map(([v, label]) => el('label', {},
    el('input', { type: 'radio', name, value: v, checked: v === value, onchange: () => onchange(v) }), el('span', { text: label })))));
}

/**
 * Režim učení. Aplikace mu předá data, prohlížeč a několik funkcí (viz `buildUi` v app.js);
 * kvíz sám řídí jen svůj panel, klepnutí na model a zvýraznění.
 */
export class Quiz {
  constructor(app) {
    Object.assign(this, app);
    this.active = false;
    this.settings = { systems: ['skeletal'], group: '', type: 'both', lang: 'cs', count: '10', ...this.read(SETTINGS) };
    this.weak = this.read(WEAK) || {};
    this.setup = el('dialog', { id: 'quiz-setup', 'aria-labelledby': 'quiz-setup-title' });
    this.end = el('dialog', { id: 'quiz-end', 'aria-labelledby': 'quiz-end-title' });
    this.end.addEventListener('close', () => { if (this.active && !this.proceed) this.exit(); this.proceed = false; });
    this.root = el('section', { id: 'quiz', 'aria-label': 'Kvíz', hidden: true },
      this.top = el('div', { class: 'quiz-top' },
        el('div', { class: 'quiz-row' }, this.progress = el('p', { class: 'quiz-progress' }), this.score = el('p', { class: 'quiz-score' }),
          el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Ukončit kvíz', onclick: () => this.exit() }, icon('close'))),
        this.bar = el('div', { class: 'quiz-bar' }),
        this.task = el('p', { class: 'quiz-task' }), this.title = el('h2', { class: 'quiz-title' }), this.sub = el('p', { class: 'quiz-sub', lang: 'la' })),
      this.bottom = el('div', { class: 'quiz-bottom' }, this.feedback = el('p', { class: 'quiz-feedback', 'aria-live': 'polite' }), this.actions = el('div', { class: 'quiz-actions' })));
    document.body.append(this.root, this.setup, this.end);
    for (const n of [this.top, this.bottom]) new ResizeObserver(() => { if (this.active) this.arrange(); }).observe(n);
  }

  read(key) { try { return JSON.parse(this.store.get(key)); } catch { return null; } }

  // ---------------------------------------------------------------- nastavení

  async open() {
    fill(this.setup, el('h2', { id: 'quiz-setup-title', text: 'Kvíz' }), el('p', { text: 'Načítám otázky' }));
    this.setup.showModal();
    await this.data.loadAllParts();
    if (this.setup.open) this.renderSetup();
  }

  /** Umí se na část zeptat zvoleným jazykem? */
  askable(e) { const l = this.settings.lang; return !!e.quiz && !e.missing && (l === 'la' || !!e.cs) && (l === 'cs' || !!e.la); }

  pool() {
    const { systems, group } = this.settings;
    return [...this.data.entries.values()].filter((e) => systems.includes(e.system) && (systems.length > 1 || !group || e.group === group) && this.askable(e));
  }

  weakPool() { return Object.keys(this.weak).map((id) => this.data.entry(id)).filter((e) => e && this.askable(e)); }

  renderSetup() {
    const s = this.settings, offered = this.data.systems.filter((x) => this.data.available(x.id) && this.data.parts({ system: x.id, quiz: true }).length);
    s.systems = s.systems.filter((id) => offered.some((x) => x.id === id));
    if (!s.systems.length && offered.length) s.systems = [offered[0].id];
    const change = (patch) => { Object.assign(s, patch); this.store.set(SETTINGS, JSON.stringify(s)); this.renderSetup(); };
    const all = s.systems.length === offered.length;
    const only = s.systems.length === 1 ? this.data.system(s.systems[0]) : null;
    const groups = only ? only.groups.map((g) => [g, this.data.parts({ system: only.id, group: g.id }).filter((e) => this.askable(e)).length]).filter(([, n]) => n) : [];
    if (s.group && !groups.some(([g]) => g.id === s.group)) s.group = '';
    const check = (id, label, checked, color, onchange) => el('label', { style: { '--sys': color } }, el('input', { type: 'checkbox', id, checked, onchange }), el('span', { text: label }));
    const pool = this.pool(), weak = this.weakPool(), n = s.count === 'all' ? pool.length : Math.min(Number(s.count), pool.length);
    const focused = this.setup.contains(document.activeElement) ? [document.activeElement.id, document.activeElement.name, document.activeElement.value] : null;
    const scroll = this.setup.scrollTop;
    fill(this.setup, 
      el('button', { type: 'button', class: 'icon-btn dialog-close', 'aria-label': 'Zavřít', 'data-close': true }, icon('close')),
      el('h2', { id: 'quiz-setup-title', text: 'Kvíz' }),
      weak.length ? el('button', { type: 'button', class: 'weak-btn', onclick: () => this.start(shuffle(weak).slice(0, 20)) }, 'Procvičit moje chyby', el('span', { text: String(weak.length) })) : null,
      el('fieldset', {}, el('legend', { text: 'Soustavy' }), el('div', { class: 'choice systems-choice' },
        offered.length > 1 ? check('qs-all', 'Všechny', all, '#132c36', () => change({ systems: all ? [offered[0].id] : offered.map((x) => x.id), group: '' })) : null,
        offered.map((x) => check(`qs-${x.id}`, x.short, s.systems.includes(x.id), x.color, (ev) => {
          const next = ev.target.checked ? [...s.systems, x.id] : s.systems.filter((id) => id !== x.id);
          change({ systems: next.length ? next : [x.id], group: '' });
        })))),
      groups.length > 1 ? el('label', { class: 'field-row' }, el('span', { text: 'Oblast' }), el('select', { id: 'qs-group', onchange: (ev) => change({ group: ev.target.value }) },
        el('option', { value: '', text: 'Celá soustava' }), groups.map(([g, c]) => el('option', { value: g.id, selected: g.id === s.group, text: `${g.cs} (${c})` })))) : null,
      radios('q-type', 'Otázky', TYPES, s.type, (type) => change({ type })),
      radios('q-lang', 'Názvy', LANGS, s.lang, (lang) => change({ lang })),
      radios('q-count', 'Počet otázek', COUNTS, s.count, (count) => change({ count })),
      el('button', { type: 'button', class: 'primary', id: 'quiz-start', disabled: !pool.length, text: pool.length ? `Začít, otázek: ${n}` : 'Tady zatím nejsou otázky', onclick: () => this.start(shuffle(pool).slice(0, n)) }));
    this.setup.scrollTop = scroll;
    if (focused) (focused[0] ? document.getElementById(focused[0]) : [...this.setup.querySelectorAll('input')].find((i) => i.name === focused[1] && i.value === focused[2]))?.focus();
  }

  // ---------------------------------------------------------------- průběh

  start(entries) {
    if (!entries.length) return;
    this.setup.close();
    if (!this.active) {
      this.before = this.snapshot();
      this.prepare();
      this.active = true;
      document.body.classList.add('quizzing');
      this.root.hidden = false;
    }
    const { type } = this.settings;
    // Stejné soustavy za sebou, ať se model mezi otázkami zbytečně nepřestavuje.
    const order = [...new Set(entries.map((e) => e.system))];
    this.list = [...entries].sort((a, b) => order.indexOf(a.system) - order.indexOf(b.system))
      .map((entry, i) => ({ entry, type: type === 'both' ? (i % 2 ? 'name' : 'find') : type }));
    this.total = this.list.length;
    this.i = 0; this.right = 0; this.second = 0; this.wrong = [];
    this.frame = null;
    this.ask();
  }

  async ask() {
    clearTimeout(this.timer);
    const turn = this.turn = (this.turn || 0) + 1;
    const q = this.q = this.list[this.i];
    if (!q) { this.finishRound(); return; }
    this.answered = false; this.attempts = 0; this.hiding = false;
    const e = q.entry;
    this.progress.textContent = q.retry ? `Opakování chyb, ${this.i - this.total + 1} z ${this.list.length - this.total}` : `Otázka ${this.i + 1} z ${this.total}`;
    this.score.textContent = `Správně ${this.right}`;
    this.bar.style.setProperty('--p', this.i / this.list.length);
    this.viewer.setSelectable(() => {});
    this.viewer.clearHighlights();
    this.say('');
    this.prompt(q);
    if (!this.viewer.hasSystem(e.system)) this.say('Načítám model');
    fill(this.actions);
    this.viewer.restoreAll();
    const ok = await this.showSystems(QUIZ_STAGE[e.system]);
    if (turn !== this.turn || !this.active) return;
    if (!ok) { this.say('Model se nepodařilo načíst. Zkontroluj připojení.'); fill(this.actions, this.button('Zkusit znovu', () => this.ask(), 'main')); return; }
    this.sides = this.viewer.sidesOf(e.id);
    if (!this.sides.length) { this.list.splice(this.i, 1); if (!q.retry) this.total--; this.ask(); return; }
    this.keys = this.sides.map((s) => `${e.id}__${s}`);
    this.say('');
    if (q.type === 'name') this.askName(q); else this.askFind(q);
  }

  /** Název podle zvoleného jazyka: hlavní řádek a případně latinský pod ním. */
  names(e) { const l = this.settings.lang; return l === 'la' ? [capital(e.la)] : l === 'both' ? [capital(e.cs), e.la] : [capital(e.cs)]; }

  prompt(q, solved = false) {
    const find = q.type === 'find', [main, sub] = solved ? [nameOf(q.entry), q.entry.cs ? q.entry.la : null] : find ? this.names(q.entry) : ['Jak se jmenuje označená část?'];
    this.task.textContent = find && !solved ? 'Najdi a klepni' : '';
    this.task.hidden = !this.task.textContent;
    this.title.textContent = main;
    this.title.classList.toggle('la', !solved && find && this.settings.lang === 'la');
    this.sub.textContent = sub || '';
    this.sub.hidden = !sub;
  }

  say(text, kind = '') { this.feedback.textContent = text; this.feedback.className = `quiz-feedback ${kind}`; this.feedback.hidden = !text; }

  button(text, onclick, kind = '') { return el('button', { type: 'button', class: kind, text, onclick }); }

  // -- najdi na modelu

  askFind(q) {
    this.renderFindActions();
    this.arrange();
    this.frameGroup(q.entry);
    this.viewer.setSelectable((t) => this.tapped(t));
  }

  /** Záběr na oblast, ve které část leží; při stejné oblasti se s kamerou nehýbe. */
  frameGroup(e) {
    const id = `${e.system}/${e.group}`;
    if (this.frame === id) return;
    this.frame = id;
    const keys = this.data.parts({ system: e.system, group: e.group }).flatMap((x) => this.viewer.sidesOf(x.id).filter((s) => s !== 'l').map((s) => `${x.id}__${s}`));
    const box = keys.length ? this.viewer.boxOf(keys.map((k) => this.viewer.part(k))) : null;
    if (!box || box.size[1] > 1.1) this.viewer.resetCamera();
    else this.viewer.focus(keys, { theta: e.group === 'zada' ? Math.PI : 0, margin: 1.15 });
  }

  renderFindActions() {
    const hidden = this.viewer.hidden.size;
    this.actions.className = 'quiz-actions';
    fill(this.actions, 
      el('button', { type: 'button', 'aria-pressed': String(this.hiding), onclick: () => { this.hiding = !this.hiding; this.say(this.hiding ? 'Klepnutím teď části skrýváš.' : ''); this.renderFindActions(); } }, icon('hide'), 'Skrývat'),
      hidden ? this.button(`Vrátit (${hidden})`, () => { this.viewer.restoreAll(); this.renderFindActions(); }) : null,
      this.button('Nevím', () => this.reveal('Hledaná část je vyznačená zeleně.')));
  }

  tapped({ key }) {
    if (!key || this.answered) return;
    const part = this.viewer.part(key), hit = this.data.entry(part.id), e = this.q.entry;
    if (this.hiding) { this.viewer.setVisible([key], false); this.renderFindActions(); return; }
    if (part.id === e.id || (part.system === e.system && this.sameName(hit, e))) {
      this.viewer.clearHighlights();
      this.viewer.highlight(key, SELECT_COLOR);
      this.solve(this.attempts === 0 ? 1 : 2);
      return;
    }
    const name = nameOf(hit);
    if (part.system !== e.system) { this.say(`${name} sem nepatří. Hledej v soustavě ${this.data.system(e.system).short.toLocaleLowerCase('cs')}.`); return; }
    this.attempts++;
    this.viewer.clearHighlights();
    this.viewer.highlight(key, WRONG_COLOR);
    if (this.attempts > 1) { this.reveal(`Tohle je ${name.toLocaleLowerCase('cs')}. Hledaná část je vyznačená zeleně.`); return; }
    this.say(`Tohle je ${name.toLocaleLowerCase('cs')}. Zkus to ještě jednou.`, 'bad');
    this.actions.firstElementChild.replaceWith(this.button('Skrýt ji', () => { this.viewer.clearHighlights(); this.viewer.setVisible([key], false); this.say('Zkus to ještě jednou.'); this.renderFindActions(); }));
  }

  reveal(text) {
    this.viewer.highlight(this.keys[0], SELECT_COLOR);
    this.solve(0, text);
    this.arrange();
    if (this.viewer.hidden.has(this.keys[0])) this.viewer.setVisible([this.keys[0]], true);
    this.viewer.focus([this.keys[0]], { orient: true, reveal: true });
    this.frame = null;
  }

  // -- jak se to jmenuje

  sameName(a, b) { return [['cs', 'cs'], ['la', 'la']].some(([k]) => a[k] && b[k] && fold(a[k]) === fold(b[k])); }

  /** Tři špatné možnosti: nejdřív ze stejné oblasti, nikdy dvě stejné ani druhé správné jméno. */
  distractors(e) {
    const key = (x) => fold(this.names(x)[0]), used = new Set([key(e), ...[...(e.csAlt || []), ...(e.laAlt || [])].map(fold)]), out = [];
    const near = (x) => (x.group === e.group ? 0 : 2) + (x.tissue === e.tissue ? 0 : 1) + (x.quiz ? 0 : 0.5);
    const l = this.settings.lang;
    const usable = this.data.parts({ system: e.system }).filter((x) => x !== e && !x.missing && (l === 'la' || x.cs) && (l === 'cs' || x.la) && !this.sameName(x, e));
    for (const x of shuffle(usable).sort((a, b) => near(a) - near(b))) {
      if (used.has(key(x))) continue;
      used.add(key(x));
      out.push(x);
      if (out.length === 3) break;
    }
    return out;
  }

  askName(q) {
    const e = q.entry;
    this.options = shuffle([e, ...this.distractors(e)]);
    this.actions.className = 'quiz-actions options';
    fill(this.actions, ...this.options.map((x, i) => {
      const [main, sub] = this.names(x);
      return el('button', { type: 'button', class: this.settings.lang === 'la' ? 'la' : '', onclick: () => this.choose(i) }, el('kbd', { text: String(i + 1), 'aria-hidden': 'true' }), el('span', {}, main, sub ? el('i', { lang: 'la', text: sub }) : null));
    }));
    this.arrange();
    this.viewer.highlight(this.keys[0], SELECT_COLOR);
    this.viewer.focus([this.keys[0]], { orient: true, reveal: true });
    this.frame = null;
  }

  choose(i) {
    if (this.answered || !this.options[i]) return;
    const e = this.q.entry, ok = this.options[i] === e, buttons = [...this.actions.children];
    buttons.forEach((b, n) => { b.disabled = true; b.classList.add(this.options[n] === e ? 'good' : n === i ? 'bad' : 'off'); });
    this.solve(ok ? 1 : 0, ok ? undefined : 'Správná odpověď je vyznačená zeleně.');
  }

  // -- vyhodnocení

  /** @param result 1 napoprvé, 2 napodruhé, 0 špatně */
  solve(result, text) {
    const q = this.q;
    this.answered = true;
    if (!q.retry) {
      if (result) this.right++; else { this.wrong.push(q.entry); this.list.push({ ...q, retry: true }); }
      if (result === 2) this.second++;
      if (result === 1) { if (this.weak[q.entry.id] > 1) this.weak[q.entry.id]--; else delete this.weak[q.entry.id]; }
    }
    if (result !== 1) this.weak[q.entry.id] = 2;
    this.store.set(WEAK, JSON.stringify(this.weak));
    this.score.textContent = `Správně ${this.right}`;
    this.bar.style.setProperty('--p', (this.i + 1) / this.list.length);
    this.prompt(q, true);
    this.say(text || (result === 2 ? 'Správně, napodruhé.' : 'Správně.'), result ? 'good' : 'bad');
    const next = this.button('Další', () => this.next(), 'main');
    if (q.type === 'name') this.actions.append(next); else { this.actions.className = 'quiz-actions'; fill(this.actions, next); }
    if (result) this.timer = setTimeout(() => this.next(), 1500);
  }

  next() { if (!this.answered || !this.active) return; this.i++; this.ask(); }

  finishRound() {
    this.viewer.setSelectable(() => {});
    this.viewer.clearHighlights();
    const wrong = this.wrong;
    this.bar.style.setProperty('--p', 1);
    const go = (fn) => () => { this.proceed = true; this.end.close(); fn(); };
    fill(this.end, 
      el('h2', { id: 'quiz-end-title', text: `Správně ${this.right} z ${this.total}` }),
      el('p', { text: [this.second ? `Z toho napodruhé: ${this.second}.` : '', wrong.length ? 'Tyhle části si ještě projdi. Klepnutím je otevřeš v atlasu.' : 'Žádná chyba.'].filter(Boolean).join(' ') }),
      wrong.length ? el('ul', { class: 'mistakes' }, wrong.map((e) => el('li', {}, el('button', { type: 'button', style: { '--sys': this.data.system(e.system).color }, onclick: go(() => this.exit(e)) },
        el('span', { class: 'sys-dot' }), el('span', {}, nameOf(e), e.cs && e.la ? el('i', { lang: 'la', text: e.la }) : null))))) : null,
      el('div', { class: 'end-actions' },
        wrong.length ? el('button', { type: 'button', class: 'primary', text: 'Zopakovat chyby', onclick: go(() => this.start(shuffle(wrong))) }) : null,
        el('button', { type: 'button', class: wrong.length ? 'secondary' : 'primary', text: 'Nový kvíz', onclick: go(() => { this.exit(); this.open(); }) }),
        el('button', { type: 'button', class: 'secondary', 'data-close': true, text: 'Zpět do atlasu' })));
    this.end.showModal();
  }

  /**
   * Ukončí kvíz a vrátí atlas do stavu před ním.
   * @param entry část, kterou má atlas rovnou otevřít
   */
  async exit(entry = null, back = true) {
    if (!this.active) return;
    clearTimeout(this.timer);
    this.turn++;
    this.active = false;
    this.proceed = true;
    if (this.end.open) this.end.close(); else this.proceed = false;
    this.root.hidden = true;
    document.body.classList.remove('quizzing');
    this.viewer.setSelectable(null);
    this.viewer.clearHighlights();
    this.finish(back && !entry);
    await this.restore(this.before);
    if (entry) this.openPart(entry.id);
  }

  /** Volá se při kroku zpět v prohlížeči. */
  leave() { this.exit(null, false); }

  // ---------------------------------------------------------------- rozvržení a klávesy

  /** Oznámí prohlížeči, co panel kvízu zakrývá. */
  measure() {
    const side = document.body.dataset.layout === 'short', top = this.top.getBoundingClientRect(), bottom = this.bottom.getBoundingClientRect();
    const covered = side || !bottom.height ? 0 : innerHeight - bottom.top;
    document.documentElement.style.setProperty('--covered', `${covered}px`);
    this.viewer.setInsets(side ? { top: 8, bottom: 8, left: 0, right: this.root.offsetWidth } : { top: top.bottom + 6, bottom: covered + 10, left: 0, right: 0 });
  }

  arrange() { this.measure(); this.viewer.invalidate(); }

  key(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    if (e.key === 'Enter' && this.answered && (e.target.tagName !== 'BUTTON' || e.target.closest('.quiz-actions'))) { e.preventDefault(); this.next(); }
    else if (/^[1-4]$/.test(e.key) && this.q?.type === 'name') this.choose(Number(e.key) - 1);
  }
}
