import { el } from './dom.js';
import { PICK_MIN_OPACITY } from '../config.js';

/** Panel soustav: přepínač, průběh načítání a průhlednost. */
export class SystemsPanel {
  constructor(root, data, { onToggle, onOpacity }) {
    this.rows = new Map();
    let vessels = false;
    for (const s of data.systems) {
      const isVessel = s.id === 'arterial' || s.id === 'venous';
      if (isVessel && !vessels) { vessels = true; root.append(el('h3', { class: 'sys-heading', text: 'Cévní soustava' })); }
      const ready = data.available(s.id);
      const box = el('input', { type: 'checkbox', role: 'switch', id: `sys-${s.id}`, disabled: !ready, onchange: () => onToggle(s.id, box.checked) });
      const status = el('span', { class: 'sys-status', text: ready ? '' : 'připravujeme' });
      const value = el('output', { for: `op-${s.id}`, text: '0 %' });
      const range = el('input', { type: 'range', id: `op-${s.id}`, min: 0, max: 90, step: 5, value: 0, 'aria-label': `Průhlednost: ${s.cs}` });
      const through = el('p', { class: 'through', text: 'Klepnutím teď vybereš části pod touto soustavou.' });
      through.hidden = true;
      range.addEventListener('input', () => {
        const t = Number(range.value);
        value.textContent = `${t} %`;
        range.style.setProperty('--fill', t / 90);
        through.hidden = 1 - t / 100 >= PICK_MIN_OPACITY;
        onOpacity(s.id, 1 - t / 100);
      });
      const slider = el('div', { class: 'sys-opacity' }, el('span', { text: 'Průhlednost' }), range, value, through);
      slider.hidden = true;
      const row = el('div', { class: `sys${isVessel ? ' sys-sub' : ''}${ready ? '' : ' soon'}`, style: { '--sys': s.color } },
        el('label', { class: 'sys-main', for: `sys-${s.id}` }, el('span', { class: 'sys-dot' }), el('span', { class: 'sys-name', text: s.cs }), status, box), slider);
      root.append(row);
      this.rows.set(s.id, { row, box, status, slider });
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
}
