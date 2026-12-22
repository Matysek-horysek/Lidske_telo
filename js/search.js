/** Bez diakritiky a malými písmeny, znak po znaku, aby seděly pozice pro zvýraznění. */
export const fold = (s) => Array.from(s).map((ch) => ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()[0] || ' ').join('');
const words = (s) => s.split(/[^a-z0-9]+/).filter(Boolean);

function scoreField(text, query, tokens) {
  if (text === query) return 100;
  if (text.startsWith(query)) return 84 - Math.min(12, (text.length - query.length) / 4);
  const list = words(text);
  if (tokens.every((t) => list.some((w) => w.startsWith(t)))) {
    const exact = tokens.filter((t) => list.includes(t)).length / tokens.length;
    return 58 + exact * 12 - Math.min(10, text.length / 8);
  }
  if (tokens.every((t) => text.includes(t))) return 28 - Math.min(10, text.length / 8);
  return 0;
}

export class SearchIndex {
  constructor(data) { this.data = data; this.cache = new Map(); }

  fields(e) {
    let f = this.cache.get(e);
    if (!f) {
      f = [];
      const add = (value, weight, alias) => { if (value) f.push({ text: fold(value).trim(), weight, value, alias }); };
      add(e.cs, 1); add(e.la, 0.98);
      for (const s of e.csAlt || []) add(s, 0.93, true);
      for (const s of e.laAlt || []) add(s, 0.92, true);
      if (!e.cs) add(e.en, 0.8);
      this.cache.set(e, f);
    }
    return f;
  }

  /** Vrací [{ entry, score, alias }]; `alias` je synonymum, podle kterého se část našla, když nesedí hlavní názvy. */
  find(text, limit = 60) {
    const query = fold(text).trim().replace(/\s+/g, ' '), tokens = words(query);
    if (!tokens.length) return [];
    const out = [];
    for (const e of this.data.entries.values()) {
      let best = 0, alias = null, main = false;
      for (const f of this.fields(e)) {
        const s = scoreField(f.text, query, tokens) * f.weight;
        if (s > 0 && !f.alias) main = true;
        if (s > best) { best = s; alias = f.alias ? f.value : null; }
      }
      if (best > 0) out.push({ entry: e, score: best, alias: main ? null : alias });
    }
    const name = (e) => e.cs || e.la || e.en || '';
    return out.sort((a, b) => b.score - a.score || name(a.entry).localeCompare(name(b.entry), 'cs', { numeric: true })).slice(0, limit);
  }
}

/** Úseky [od, do] textu, které odpovídají hledání. */
export function matchRanges(value, query) {
  const text = fold(value), out = [];
  for (const t of words(fold(query))) {
    let at = -1;
    for (const m of text.matchAll(/[a-z0-9]+/g)) if (m[0].startsWith(t)) { at = m.index; break; }
    if (at < 0) at = text.indexOf(t);
    if (at >= 0) out.push([at, at + t.length]);
  }
  return out.sort((a, b) => a[0] - b[0]).filter((r, i, all) => !i || r[0] >= all[i - 1][1]);
}
