import { $, el } from './dom.js';
import { nameOf } from '../data.js';
import { SearchIndex, matchRanges } from '../search.js';

function marked(text, query) {
  const out = [];
  let at = 0;
  for (const [a, b] of matchRanges(text, query)) { out.push(text.slice(at, a), el('mark', { text: text.slice(a, b) })); at = b; }
  out.push(text.slice(at));
  return out;
}

/** Vyhledávání; prázdné pole nabídne skupiny k procházení. */
export class SearchBox {
  constructor(data, { onOpen, onClose, onPick, exists }) {
    Object.assign(this, { data, onOpen, onClose, onPick, exists });
    this.index = new SearchIndex(data);
    this.input = $('#search'); this.list = $('#results'); this.root = $('#search-panel');
    this.active = -1; this.group = null;
    this.input.addEventListener('focus', () => this.open());
    this.input.addEventListener('input', () => { this.group = null; this.render(); });
    this.input.addEventListener('keydown', (e) => this.key(e));
    $('#search-cancel').addEventListener('click', () => this.close(true));
    $('#search-clear').addEventListener('click', () => { this.input.value = ''; this.group = null; this.render(); this.input.focus(); });
    this.list.addEventListener('pointerdown', () => { if (matchMedia('(pointer: coarse)').matches) this.input.blur(); });
  }

  async open() {
    if (this.isOpen) return;
    this.isOpen = true;
    document.body.classList.add('searching');
    this.input.setAttribute('aria-expanded', 'true');
    this.onOpen();
    this.render();
    await this.data.loadAllParts();
    this.index.cache.clear();
    if (this.isOpen) this.render();
  }

  close(user = false) {
    if (!this.isOpen) return;
    this.isOpen = false;
    document.body.classList.remove('searching');
    this.input.setAttribute('aria-expanded', 'false');
    this.input.value = ''; this.group = null;
    this.input.blur();
    this.list.replaceChildren();
    $('#search-clear').hidden = true;
    this.onClose(user);
  }

  render() {
    const q = this.input.value.trim();
    $('#search-clear').hidden = !this.input.value;
    this.active = -1;
    this.input.removeAttribute('aria-activedescendant');
    this.list.scrollTop = 0;
    if (!q) return this.renderGroups();
    this.hits = this.index.find(q).filter((h) => this.exists(h.entry));
    if (!this.hits.length) { this.list.replaceChildren(el('p', { class: 'empty', text: `Pro „${q}“ tu nic není. Zkus kratší část názvu, třeba jen začátek slova.` })); return undefined; }
    this.list.replaceChildren(el('ul', { role: 'listbox', id: 'hits', 'aria-label': 'Výsledky' }, this.hits.map((h, i) => this.item(h, i, q))));
    return undefined;
  }

  item({ entry: e, alias }, i, q = '') {
    return el('li', { role: 'option', id: `hit-${i}`, 'aria-selected': 'false', style: { '--sys': this.data.system(e.system).color }, onclick: () => this.choose(i) },
      el('span', { class: 'sys-dot' }),
      el('span', { class: 'hit-text' },
        el('span', { class: 'hit-cs' }, marked(nameOf(e), q)),
        e.cs && e.la ? el('i', { class: 'hit-la', lang: 'la' }, marked(e.la, q)) : null,
        alias ? el('span', { class: 'hit-alias' }, marked(alias, q)) : null));
  }

  renderGroups() {
    this.hits = null;
    if (this.group) {
      const [system, group] = this.group;
      const collator = new Intl.Collator('cs', { numeric: true });
      this.hits = this.data.parts({ system, group }).filter(this.exists).map((entry) => ({ entry })).sort((a, b) => collator.compare(nameOf(a.entry), nameOf(b.entry)));
      const label = this.data.system(system).groups.find((g) => g.id === group).cs;
      this.list.replaceChildren(
        el('button', { type: 'button', class: 'back', text: 'Všechny skupiny', onclick: () => { this.group = null; this.render(); } }),
        el('h3', { text: label }),
        el('ul', { role: 'listbox', id: 'hits', 'aria-label': label }, this.hits.map((h, i) => this.item(h, i))));
      this.list.scrollTop = 0;
      return;
    }
    const blocks = this.data.systems.filter((s) => this.data.available(s.id)).map((s) => {
      const groups = s.groups.map((g) => [g, this.data.parts({ system: s.id, group: g.id }).filter(this.exists).length]).filter(([, n]) => n);
      return groups.length ? [el('h3', { text: s.cs }), el('div', { class: 'groups' }, groups.map(([g, n]) => el('button', {
        type: 'button', style: { '--sys': s.color }, onclick: () => { this.group = [s.id, g.id]; this.render(); },
      }, g.cs, el('span', { text: String(n) }))))] : [];
    });
    this.list.replaceChildren(...blocks.flat());
  }

  choose(i) {
    const h = this.hits?.[i];
    if (!h) return;
    this.close();
    this.onPick(h.entry);
  }

  key(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.close(true); return; }
    if (e.key === 'Enter') { e.preventDefault(); this.choose(Math.max(0, this.active)); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const items = [...this.list.querySelectorAll('[role=option]')];
    if (!items.length) return;
    items[this.active]?.setAttribute('aria-selected', 'false');
    this.active = (this.active + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
    items[this.active].setAttribute('aria-selected', 'true');
    items[this.active].scrollIntoView({ block: 'nearest' });
    this.input.setAttribute('aria-activedescendant', items[this.active].id);
  }
}
