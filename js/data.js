import { versioned } from './config.js';

async function json(url) {
  const r = await fetch(versioned(url));
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
}

/** Stáhne soubor a průběžně hlásí podíl 0–1. */
export async function download(url, bytes, onProgress) {
  const r = await fetch(versioned(url));
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  if (!r.body || !bytes) return r.arrayBuffer();
  const reader = r.body.getReader(), chunks = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    onProgress?.(Math.min(1, got / bytes));
  }
  return new Blob(chunks).arrayBuffer();
}

/** Popisy částí a seznam soustav. Každý soubor se stáhne nejvýš jednou. */
export class AtlasData {
  constructor() {
    this.systems = [];
    this.manifest = {};
    this.entries = new Map();
    this.partFiles = new Map();
  }

  async init() {
    [this.systems, this.manifest] = await Promise.all([json('data/systems.json'), json('models/manifest.json')]);
  }

  system(id) { return this.systems.find((s) => s.id === id); }
  available(id) { return !!this.manifest[id]; }
  groupName(entry) { return this.system(entry.system)?.groups.find((g) => g.id === entry.group)?.cs || null; }

  /** Načte popisy soustavy. Chyba není fatální: model funguje i bez nich. */
  loadParts(systemId) {
    if (!this.partFiles.has(systemId)) {
      this.partFiles.set(systemId, json(`data/parts/${systemId}.json`).then((list) => {
        for (const e of list) this.entries.set(e.id, e);
        return true;
      }).catch(() => { this.partFiles.delete(systemId); return false; }));
    }
    return this.partFiles.get(systemId);
  }

  loadAllParts() { return Promise.all(this.systems.filter((s) => this.available(s.id)).map((s) => this.loadParts(s.id))); }

  loadSources() {
    this.sources ||= json('data/sources.json').catch(() => { this.sources = null; return {}; });
    return this.sources;
  }

  entry(id) { return this.entries.get(id); }

  /** Část, která je v modelu, ale nemá popis, dostane náhradní záznam s anglickým názvem. */
  entryOrStub(id, systemId, side) {
    let e = this.entries.get(id);
    if (!e) {
      const words = id.replace(/-/g, ' ');
      e = { id, system: systemId, en: words[0].toUpperCase() + words.slice(1), paired: side !== 'm', missing: true };
      this.entries.set(id, e);
    }
    return e;
  }

  /** Části pro výpis a kvíz. */
  parts({ system, group, quiz } = {}) {
    return [...this.entries.values()].filter((e) => (!system || e.system === system) && (!group || e.group === group) && (quiz === undefined || !!e.quiz === quiz));
  }
}

export const capital = (s) => (s ? s[0].toLocaleUpperCase('cs') + s.slice(1) : s);
/** Název k zobrazení: český, jinak latinský, jinak anglický. */
export const nameOf = (e) => capital(e.cs || e.la || e.en || e.id);
