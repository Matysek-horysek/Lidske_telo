import { $, el, icon, inkOn } from './dom.js';
import { capital, nameOf } from '../data.js';

const FIELDS = [
  ['fn', 'Funkce'],
  ['origin', 'Začátek'], ['insertion', 'Úpon'], ['innervation', 'Inervace'],
  ['from', 'Odkud vede'], ['supplies', 'Co zásobuje'],
  ['drains', 'Odkud sbírá krev'], ['to', 'Kam ústí'],
];
const SIDE_LABEL = { l: 'levá strana', r: 'pravá strana', both: 'obě strany' };

const unsure = (e, key) => (e.unsure?.includes(key) ? el('span', { class: 'verify', text: 'k ověření' }) : null);

/** Karta vybrané části. */
export class Card {
  constructor(root, data, actions) {
    this.root = root; this.data = data; this.actions = actions;
    this.nodes = Object.fromEntries(['tag', 'title', 'latin', 'body'].map((k) => [k, $(`#card-${k}`)]));
    $('#card-close').addEventListener('click', () => actions.close());
    $('#act-hide').addEventListener('click', () => actions.hide());
    $('#act-isolate').addEventListener('click', () => actions.isolate());
    $('#act-focus').addEventListener('click', () => actions.focus());
  }

  /** @param sides strany v modelu, @param sel vybrané strany */
  show(e, sides, sel) {
    const { tag, title, latin, body } = this.nodes, sys = this.data.system(e.system);
    const pair = sides.length > 1, state = sel.length > 1 ? 'both' : sel[0];
    this.root.style.setProperty('--sys', sys.color);
    this.root.style.setProperty('--sys-ink', inkOn(sys.color));
    const group = this.data.groupName(e);
    const where = group && group.toLocaleLowerCase('cs') !== sys.cs.toLocaleLowerCase('cs') ? group.toLocaleLowerCase('cs') : null;
    tag.replaceChildren(el('span', { class: 'sys-tag', text: sys.short || sys.cs }), el('span', { text: [where, SIDE_LABEL[state]].filter(Boolean).join(', ') }));
    title.replaceChildren(nameOf(e), ...(e.cs ? [unsure(e, 'cs')].filter(Boolean) : []));
    // Bez českého názvu je v titulku latinský (nebo anglický) a pod ním upozornění, vidět je i na sbalené kartě.
    const noCzech = !e.cs && !e.missing;
    latin.replaceChildren(...(noCzech ? ['český název zatím není ověřený'] : e.cs && e.la ? [e.la, unsure(e, 'la')].filter(Boolean) : []));
    latin.classList.toggle('missing', noCzech);
    latin.lang = noCzech ? 'cs' : 'la';
    latin.hidden = !latin.hasChildNodes();

    const rows = [];
    if (e.missing) rows.push(el('p', { class: 'note', text: 'Popis chybí.' }));
    else {
      if (e.cs && e.la === null) rows.push(el('p', { class: 'note', text: 'Latinský název zatím není ověřený.' }));
      rows.push(el('dl', { class: 'facts' }, FIELDS.filter(([k]) => k in e).map(([k, label]) => el('div', {},
        el('dt', {}, label, unsure(e, k)),
        el('dd', e[k] ? { text: capital(e[k]) } : { class: 'muted', text: 'údaj zatím není ověřený' })))));
      const also = [...(e.csAlt || []), ...(e.laAlt || [])];
      if (also.length) rows.push(el('p', { class: 'also' }, el('span', { text: 'Také: ' }), also.join(', ')));
    }
    if (!e.missing && e.system !== 'skeletal') rows.push(el('p', { class: 'caveat', text: 'Orientační popis, údaje si ověř v učebnici.' }));
    if (pair) {
      const make = (value, label) => el('button', { type: 'button', 'aria-pressed': String(state === value), onclick: () => this.actions.side(value), text: label });
      rows.unshift(el('div', { class: 'seg', role: 'group', 'aria-label': 'Strana těla' }, make('r', 'Pravá'), make('l', 'Levá'), make('both', 'Obě strany')));
    }
    const list = el('ul');
    const sources = e.sources?.length ? el('details', { class: 'sources' }, el('summary', { text: 'Zdroje' }), list) : null;
    if (sources) {
      this.data.loadSources().then((all) => list.replaceChildren(...e.sources.map((k) => {
        const s = all[k];
        return el('li', {}, s?.url ? el('a', { href: s.url, target: '_blank', rel: 'noopener', text: s.title }) : s?.title || k);
      })));
      rows.push(sources);
    }
    rows.push(el('button', { class: 'text-btn', type: 'button', onclick: () => this.actions.share() }, icon('link'), 'Zkopírovat odkaz na tuto část'));
    body.replaceChildren(...rows);
  }

  setIsolated(on) {
    const b = $('#act-isolate');
    b.setAttribute('aria-pressed', String(on));
    b.lastElementChild.textContent = on ? 'Zrušit izolaci' : 'Izolovat';
  }
}
