/**
 * Adresa a tlačítko Zpět.
 * `#cast=femur&strana=l` = vybraná část. Otevřený panel (soustavy, hledání) má vlastní krok
 * v historii bez změny adresy, takže Zpět na mobilu panel zavře a neopustí stránku.
 */
export class Router {
  constructor({ onPart, onLayers }) {
    this.onPart = onPart; this.onLayers = onLayers;
    addEventListener('popstate', () => this.sync());
  }

  read() {
    const q = new URLSearchParams(location.hash.slice(1));
    const id = q.get('cast');
    return id ? { id, side: q.get('strana') } : null;
  }

  sync() {
    this.onLayers(history.state?.layer || null);
    this.onPart(this.read());
  }

  write(state, hash) {
    const url = location.pathname + location.search + hash;
    // Prázdný krok po zavřené kartě nebo otevřený panel se přepíše, ať se historie nehromadí.
    const reuse = history.state && (history.state.card || history.state.idle || history.state.layer);
    history[reuse ? 'replaceState' : 'pushState'](state, '', url);
  }

  part(id, side) { this.write({ card: true }, `#cast=${encodeURIComponent(id)}${side ? `&strana=${side}` : ''}`); }

  clearPart() { if (location.hash) history.replaceState({ idle: true }, '', location.pathname + location.search); }

  openLayer(name) {
    if (history.state?.layer === name) return;
    if (history.state?.idle || history.state?.layer) history.replaceState({ layer: name }, '', location.href);
    else history.pushState({ layer: name }, '', location.href);
  }

  closeLayer(name) { if (history.state?.layer === name) history.back(); }

  link(id, side) { return `${location.origin}${location.pathname}#cast=${encodeURIComponent(id)}${side ? `&strana=${side}` : ''}`; }
}
