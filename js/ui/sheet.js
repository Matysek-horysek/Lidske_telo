/**
 * Panel, který na mobilu vyjíždí zespodu (nakouknutí / rozbalení) a na šířku stojí u kraje.
 * Prvek má `[data-handle]` (lišta k uchopení), `[data-peek]` (vždy viditelná část) a `[data-body]`.
 */
export class Sheet {
  constructor(root, { peek = false, onClose, onChange, isSheet }) {
    Object.assign(this, { root, canPeek: peek, onClose, onChange, isSheet });
    this.handle = root.querySelector('[data-handle]');
    this.head = root.querySelector('[data-peek]');
    this.body = root.querySelector('[data-body]');
    this.state = 'closed';
    this.offset = 0;
    this.apply();
    this.handle.addEventListener('click', () => { if (!this.dragged) this.set(this.state === 'peek' ? 'full' : this.canPeek ? 'peek' : 'closed', true); });
    // Klepnutí na název kartu rozbalí nebo sbalí, nejen úzké držátko.
    if (peek) this.head.addEventListener('click', (e) => { if (!this.dragged && this.isSheet() && !e.target.closest('button, a, input')) this.set(this.state === 'peek' ? 'full' : 'peek', true); });
    for (const n of new Set([this.handle, this.head])) {
      n.addEventListener('pointerdown', (e) => this.start(e));
      n.addEventListener('pointermove', (e) => this.drag(e));
      n.addEventListener('pointerup', (e) => this.end(e));
      n.addEventListener('pointercancel', (e) => this.end(e));
    }
    new ResizeObserver(() => { if (this.state !== 'closed' && !this.from) this.apply(); }).observe(root);
    new ResizeObserver(() => { if (this.state !== 'closed' && !this.from) this.apply(); }).observe(this.head);
  }

  get open() { return this.state !== 'closed'; }
  height() { return this.root.offsetHeight; }
  peekHeight() { return Math.min(this.height(), this.body.offsetTop + (parseFloat(getComputedStyle(this.root).paddingBottom) || 0)); }

  /** Kolik px panel zakrývá odspodu. */
  covered() {
    if (!this.isSheet() || !this.open) return 0;
    return this.state === 'peek' ? this.peekHeight() : this.height();
  }

  set(state, user = false) {
    if (state === 'peek' && !this.canPeek) state = 'full';
    this.state = state;
    this.apply();
    if (state === 'closed' && user) this.onClose?.();
  }

  apply() {
    const sheet = this.isSheet(), h = this.height();
    this.root.dataset.state = this.state;
    this.root.inert = !this.open;
    this.body.inert = sheet && this.state === 'peek';
    this.handle.setAttribute('aria-expanded', String(this.state === 'full'));
    this.offset = !sheet ? 0 : this.state === 'closed' ? h + 24 : h - this.covered();
    if (sheet) this.root.style.transform = `translate3d(0, ${this.offset}px, 0)`;
    else this.root.style.removeProperty('transform');
    if (this.state !== 'full') this.body.scrollTop = 0;
    this.onChange?.();
  }

  start(e) {
    if (!this.isSheet() || (e.target.closest('button, a, input') && !e.target.closest('[data-handle]'))) return;
    this.from = { y: e.clientY, offset: this.offset, t: e.timeStamp };
    this.dragged = false;
    this.v = 0; this.last = { y: e.clientY, t: e.timeStamp };
  }

  drag(e) {
    if (!this.from) return;
    const dy = e.clientY - this.from.y;
    if (!this.dragged) {
      if (Math.abs(dy) < 6) return;
      this.dragged = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      this.root.classList.add('dragging');
    }
    const dt = Math.max(1, e.timeStamp - this.last.t);
    this.v = this.v * 0.6 + ((e.clientY - this.last.y) / dt) * 0.4;
    this.last = { y: e.clientY, t: e.timeStamp };
    this.offset = Math.max(0, this.from.offset + dy);
    this.root.style.transform = `translate3d(0, ${this.offset}px, 0)`;
  }

  end() {
    if (!this.from) return;
    this.from = null;
    this.root.classList.remove('dragging');
    if (!this.dragged) return;
    setTimeout(() => { this.dragged = false; });
    const h = this.height(), peek = h - this.peekHeight(), landing = this.offset + this.v * 160;
    const stops = [['full', 0], ...(this.canPeek ? [['peek', peek]] : []), ['closed', h]];
    let best = stops[0];
    for (const s of stops) if (Math.abs(s[1] - landing) < Math.abs(best[1] - landing)) best = s;
    this.set(best[0], true);
  }
}
