import { Color } from '../../vendor/three/three.min.js';

const c = new Color();
const hsl = {};

/** Stabilní pseudonáhodné číslo 0–1 z textu (levá a pravá strana mají stejnou barvu). */
export function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

const bytes = () => { const n = c.getHex('srgb'); return [n >> 16, (n >> 8) & 255, n & 255]; };

export function toBytes(hex) { c.set(hex); return bytes(); }

// Rozptyl odstínu a světlosti: svaly výrazně, cévy a nervy jen trochu.
const VARIETY = { muscle: [0.04, 0.2], artery: [0.02, 0.1], vein: [0.03, 0.14], nerve: [0.03, 0.1] };

/** Barva tkáně s mírnou odchylkou, aby se od sebe sousední části odlišily. */
export function tissueColor(hex, id, kind) {
  c.set(hex).getHSL(hsl, 'srgb');
  const [h, l] = VARIETY[kind] || [0.035, 0.085];
  const a = hash(id) - 0.5, b = hash(`${id}*`) - 0.5;
  c.setHSL((hsl.h + b * h + 1) % 1, Math.min(1, hsl.s * (1 + b * 0.35)), Math.min(0.97, hsl.l + a * l), 'srgb');
  return bytes();
}

/** Výrazně odlišné odstíny; zelená výběru (cca 95–180°) se vynechává. */
export function distinctColor(order) {
  const turn = (order * 0.618034) % 1;
  const hue = (182 + turn * 270) % 360;
  const tier = order % 3;
  c.setHSL(hue / 360, [0.58, 0.72, 0.46][tier], [0.70, 0.79, 0.62][tier], 'srgb');
  return bytes();
}
