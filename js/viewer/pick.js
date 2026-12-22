/** Průsečík paprsku s kvádrem části; vrací vzdálenost vstupu, nebo -1. */
function boxHit(p, o, d, limit) {
  let t0 = 0, t1 = limit;
  for (let a = 0; a < 3; a++) {
    if (Math.abs(d[a]) < 1e-12) {
      if (o[a] < p.min[a] || o[a] > p.max[a]) return -1;
      continue;
    }
    let n = (p.min[a] - o[a]) / d[a], f = (p.max[a] - o[a]) / d[a];
    if (n > f) { const s = n; n = f; f = s; }
    if (n > t0) t0 = n;
    if (f < t1) t1 = f;
    if (t0 > t1) return -1;
  }
  return t0;
}

/** Möller–Trumbore přes trojúhelníky jedné části, přímo v celočíselných souřadnicích modelu. */
function meshHit(sys, p, o, d, limit) {
  const { packed: v, index: ix, origin: g, step: s } = sys;
  const ox = (o[0] - g[0]) / s, oy = (o[1] - g[1]) / s, oz = (o[2] - g[2]) / s;
  const dx = d[0] / s, dy = d[1] / s, dz = d[2] / s;
  let best = limit;
  for (let i = p.iStart, end = p.iStart + p.iCount; i < end; i += 3) {
    const a = ix[i] * 4, b = ix[i + 1] * 4, c = ix[i + 2] * 4;
    const ax = v[a], ay = v[a + 1], az = v[a + 2];
    const e1x = v[b] - ax, e1y = v[b + 1] - ay, e1z = v[b + 2] - az;
    const e2x = v[c] - ax, e2y = v[c + 1] - ay, e2z = v[c + 2] - az;
    const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (det === 0) continue;
    const inv = 1 / det;
    const tx = ox - ax, ty = oy - ay, tz = oz - az;
    const u = (tx * px + ty * py + tz * pz) * inv;
    if (u < 0 || u > 1) continue;
    const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
    const w = (dx * qx + dy * qy + dz * qz) * inv;
    if (w < 0 || u + w > 1) continue;
    const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
    if (t > 0 && t < best) best = t;
  }
  return best < limit ? best : -1;
}

/**
 * Nejbližší část na paprsku.
 * @param systems pole { baked, isVisible(part) }
 * @param near nejmenší vzdálenost (to, co je před ořezovou rovinou, není vidět)
 */
export function pick(systems, o, d, near = 0, far = 100) {
  const start = [o[0] + d[0] * near, o[1] + d[1] * near, o[2] + d[2] * near];
  const candidates = [];
  for (const { baked, isVisible } of systems) {
    for (const part of baked.parts) {
      if (!isVisible(part)) continue;
      const t = boxHit(part, start, d, far);
      if (t >= 0) candidates.push({ t, part, baked });
    }
  }
  candidates.sort((a, b) => a.t - b.t);
  let best = far, hit = null;
  for (const c of candidates) {
    if (c.t > best) break;
    const t = meshHit(c.baked, c.part, start, d, best);
    if (t >= 0) { best = t; hit = c.part; }
  }
  return hit && { part: hit, distance: best + near, point: [0, 1, 2].map((a) => start[a] + d[a] * best) };
}
