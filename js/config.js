// Verze pro obcházení mezipaměti; bere se z odkazu na css/app.css v index.html.
export const VERSION = window.ATLAS_VERSION || '1';
export const START_SYSTEM = 'skeletal';

/** Přidá k adrese verzi, aby se po nasazení nenačetla stará data. */
export const versioned = (url) => `${url}?v=${VERSION}`;

// Zelená je jediný odstín, který nemá žádná soustava, proto značí výběr.
export const SELECT_COLOR = '#00b26b';

// Soustava průhledná alespoň takto se při klepnutí přeskočí a vybere se část pod ní.
export const PICK_MIN_OPACITY = 0.21;

export const TISSUE_COLORS = {
  bone: '#eddfc0', cartilage: '#9dc6d2', tooth: '#fdf9ee', disc: '#86b4c6',
  muscle: '#b8453b', tendon: '#e9dfcd', artery: '#dc2430', vein: '#2f62d9',
  nerve: '#f2b52b', organ: '#b5698f',
};

export const DEFAULT_TISSUE = {
  skeletal: 'bone', muscular: 'muscle', arterial: 'artery', venous: 'vein', nervous: 'nerve', organs: 'organ',
};

// Pořadí kreslení průhledných soustav: hlubší dřív.
export const DRAW_ORDER = { organs: 1, arterial: 2, venous: 3, nervous: 4, skeletal: 5, muscular: 6 };
