import { el } from './dom.js';
import { PICK_MIN_OPACITY } from '../config.js';

/** Panel soustav: hotové pohledy, přepínače, průběh načítání a průhlednost. */
export class SystemsPanel {
  constructor(root, data, { presets, onPreset, onToggle, onOpacity, onUncover }) {
    this.rows = new Map();
    this.onOpacity = onOpacity;
    root.append(el('h3', { class: 'preset-heading', text: 'Rychlé pohledy' }), el('div', { class: 'presets' },
      presets.map((p) => el('button', { type: 'button', text: p.name, style: { '--sys': data.system(p.main).color }, onclick: () => onPreset(p) }))));
    let vessels = false;
    for (const s of data.systems.filter((x) => data.available(x.id))) {
      const isVessel = s.id === 'arterial' || s.id === 'venous';
      if (isVessel && !vessels) { vessels = true; root.append(el('h3', { class: 'sys-heading', text: 'Cévní soustava' })); }
      const box = el('input', { type: 'checkbox', role: 'switch', id: `sys-${s.id}`, onchange: () => onToggle(s.id, box.checked) });
      const status = el('span', { class: 'sys-status' });
      const value = el('output', { for: `op-${s.id}`, text: '0 %' });
      const range = el('input', { type: 'range', id: `op-${s.id}`, min: 0, max: 90, step: 5, value: 0, 'aria-label': `Průhlednost: ${s.cs}` });
      const through = el('p', { class: 'through', text: 'Klepnutím teď vybereš části pod touto soustavou.' });
      through.hidden = true;
      range.addEventListener('input', () => { this.show(s.id, 1 - range.value / 100); onOpacity(s.id, 1 - range.value / 100); });
      const slider = el('div', { class: 'sys-opacity' }, el('span', { text: 'Průhlednost' }), range, value, through);
      slider.hidden = true;
      const uncover = el('button', { class: 'uncover', type: 'button', onclick: () => onUncover(s.id) });
      uncover.hidden = true;
      root.append(el('div', { class: `sys${isVessel ? ' sys-sub' : ''}`, style: { '--sys': s.color } },
        el('label', { class: 'sys-main', for: `sys-${s.id}` }, el('span', { class: 'sys-dot' }), el('span', { class: 'sys-name', text: s.cs }), status, box), slider, uncover));
      this.rows.set(s.id, { row: root.lastElementChild, box, status, slider, range, value, through, uncover });
    }
  }

  set(id, { on, progress = null, failed = false }) {
    const r = this.rows.get(id);
    if (!r) return;
    r.box.checked = on;
    r.slider.hidden = !on || progress !== null;
    r.row.classList.toggle('busy', progress !== null);
    r.row.style.setProperty('--p', progress ?? 0);
    r.status.textContent = failed ? 'nepodařilo se načíst' : progress !== null ? `${Math.round(progress * 100)} %` : '';
  }

  /** Srovná posuvník s krytím soustavy. */
  show(id, opacity) {
    const r = this.rows.get(id), t = Math.round((1 - opacity) * 100);
    if (!r) return;
    r.range.value = t;
    r.value.textContent = `${t} %`;
    r.through.hidden = opacity >= PICK_MIN_OPACITY;
  }

  /** Nabídne odkrytí soustavy, kterou zakrývají jiné (`covers` = jejich krátké názvy). */
  setCovered(id, covers) {
    const r = this.rows.get(id);
    if (!r) return;
    const offer = r.uncover.hidden && covers.length;
    r.uncover.hidden = !covers.length;
    // Nabídka u spodních řádků by na mobilu zůstala pod okrajem.
    if (offer) requestAnimationFrame(() => r.row.scrollIntoView({ block: 'nearest' }));
    r.uncover.textContent = `Zprůhlednit ${covers.join(' a ').toLocaleLowerCase('cs')}, ať je vidět`;
  }
}
