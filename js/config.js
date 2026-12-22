// Verze pro obcházení mezipaměti; bere se z odkazu na css/app.css v index.html.
export const VERSION = window.ATLAS_VERSION || '1';
export const START_SYSTEM = 'skeletal';

/** Přidá k adrese verzi, aby se po nasazení nenačetla stará data. */
export const versioned = (url) => `${url}?v=${VERSION}`;

// Zelená je jediný odstín, který nemá žádná soustava, proto značí výběr.
export const SELECT_COLOR = '#00b26b';

// Soustava průhledná alespoň takto se při klepnutí přeskočí a vybere se část pod ní.
export const PICK_MIN_OPACITY = 0.21;

// Jak krycí zůstane okolí, když se kvůli zakryté části zprůhlední.
export const FADE_OPACITY = 0.2;

// Tenké útvary mají při dotyku přednost před tím, co je těsně za nimi.
export const THIN_SYSTEMS = new Set(['arterial', 'venous', 'nervous']);

export const TISSUE_COLORS = {
  bone: '#eddfc0', cartilage: '#9dc6d2', tooth: '#fdf9ee', disc: '#86b4c6',
  muscle: '#bd5a4c', tendon: '#e9dfcd', artery: '#dc2430', vein: '#2f62d9',
  nerve: '#f2b52b', organ: '#b5698f',
};

export const DEFAULT_TISSUE = {
  skeletal: 'bone', muscular: 'muscle', arterial: 'artery', venous: 'vein', nervous: 'nerve', organs: 'organ',
};

// Hotové pohledy: krytí zapnutých soustav, ostatní se vypnou. `focus` = skupina, na kterou se přiblíží.
export const PRESETS = [
  { name: 'Jen kosti', main: 'skeletal', systems: { skeletal: 1 } },
  { name: 'Svaly', main: 'muscular', systems: { skeletal: 1, muscular: 1 } },
  { name: 'Cévy', main: 'arterial', systems: { arterial: 1, venous: 1, skeletal: 0.2 } },
  { name: 'Nervy', main: 'nervous', systems: { nervous: 1, skeletal: 0.2 } },
  { name: 'Orgány', main: 'organs', systems: { organs: 1, skeletal: 0.2 } },
  { name: 'Mozek', main: 'nervous', systems: { nervous: 1, skeletal: 0.15 }, focus: 'mozek', theta: 0.9 },
];

// Které soustavy zakrývají jiné, když jsou plné.
export const COVERS = { muscular: ['arterial', 'venous', 'nervous', 'organs'], skeletal: ['nervous', 'organs'] };

// Pořadí kreslení průhledných soustav: hlubší dřív.
export const DRAW_ORDER = { organs: 1, arterial: 2, venous: 3, nervous: 4, skeletal: 5, muscular: 6 };

// Kvíz: co je při otázce z dané soustavy vidět a jak moc to kryje.
export const QUIZ_STAGE = {
  skeletal: { skeletal: 1 }, muscular: { skeletal: 1, muscular: 1 }, arterial: { arterial: 1, skeletal: 0.2 },
  venous: { venous: 1, skeletal: 0.2 }, nervous: { nervous: 1, skeletal: 0.2 }, organs: { organs: 1, skeletal: 0.2 },
};
export const WRONG_COLOR = '#b5179e';
