import { BufferAttribute, BufferGeometry, InterleavedBuffer, InterleavedBufferAttribute, Matrix3, Sphere, Vector3 } from '../../vendor/three/three.min.js';

const NODE = /^(.+)__([lrm])$/;
const pause = () => new Promise((r) => setTimeout(r));

/** Najde nejbližší uzel pojmenovaný `<id>__<strana>`. */
function partName(object) {
  for (let o = object; o; o = o.parent) {
    const m = NODE.exec(o.userData?.name || o.name || '');
    if (m) return m;
  }
  return null;
}

/**
 * Sloučí všechny uzly soustavy do jedné geometrie.
 * Vrchol má 12 bajtů: poloha 3× uint16 + index části uint16 a normála 4× int8.
 * Části leží v bufferech za sebou, takže výběr i zvýraznění pracují s jejich rozsahem.
 */
export async function bake(root) {
  root.updateMatrixWorld(true);
  const groups = new Map();
  let vertexTotal = 0, indexTotal = 0;
  root.traverse((o) => {
    if (!o.isMesh) return;
    const m = partName(o);
    const key = m ? `${m[1]}__${m[2]}` : `${o.name || 'cast'}__m`;
    if (!groups.has(key)) groups.set(key, { id: m ? m[1] : o.name || 'cast', side: m ? m[2] : 'm', meshes: [] });
    groups.get(key).meshes.push(o);
    const g = o.geometry;
    vertexTotal += g.attributes.position.count;
    indexTotal += g.index ? g.index.count : g.attributes.position.count;
  });

  const world = new Float32Array(vertexTotal * 3);
  const normals = new Int8Array(vertexTotal * 4);
  const index = new Uint32Array(indexTotal);
  const parts = [];
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const nm = new Matrix3();
  let v = 0, i = 0, slice = performance.now();

  for (const [key, g] of groups) {
    const part = { key, id: g.id, side: g.side, index: parts.length, vStart: v, iStart: i,
      min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
    for (const mesh of g.meshes) {
      const e = mesh.matrixWorld.elements;
      const flip = mesh.matrixWorld.determinant() < 0;
      const n = nm.getNormalMatrix(mesh.matrixWorld).elements;
      const pos = mesh.geometry.attributes.position, nor = mesh.geometry.attributes.normal, idx = mesh.geometry.index;
      const base = v;
      for (let k = 0; k < pos.count; k++, v++) {
        const x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k);
        for (let a = 0; a < 3; a++) {
          const w = e[a] * x + e[4 + a] * y + e[8 + a] * z + e[12 + a];
          world[v * 3 + a] = w;
          if (w < part.min[a]) part.min[a] = w;
          if (w > part.max[a]) part.max[a] = w;
        }
        if (nor) {
          const p = nor.getX(k), q = nor.getY(k), r = nor.getZ(k);
          const nx = n[0] * p + n[3] * q + n[6] * r, ny = n[1] * p + n[4] * q + n[7] * r, nz = n[2] * p + n[5] * q + n[8] * r;
          const s = 127 / (Math.hypot(nx, ny, nz) || 1);
          normals[v * 4] = Math.round(nx * s); normals[v * 4 + 1] = Math.round(ny * s); normals[v * 4 + 2] = Math.round(nz * s);
        }
      }
      const count = idx ? idx.count : pos.count;
      for (let k = 0; k + 2 < count; k += 3) {
        const a = idx ? idx.getX(k) : k, b = idx ? idx.getX(k + 1) : k + 1, c = idx ? idx.getX(k + 2) : k + 2;
        index[i++] = base + a; index[i++] = base + (flip ? c : b); index[i++] = base + (flip ? b : c);
      }
    }
    part.vCount = v - part.vStart;
    part.iCount = i - part.iStart;
    for (let a = 0; a < 3; a++) { min[a] = Math.min(min[a], part.min[a]); max[a] = Math.max(max[a], part.max[a]); }
    parts.push(part);
    if (performance.now() - slice > 24) { await pause(); slice = performance.now(); }
  }

  // Jedno měřítko pro všechny osy, aby zůstaly správné normály. U těla vychází krok asi 0,03 mm.
  const extent = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]) || 1;
  const step = extent / 65535;
  const packed = new Uint16Array(vertexTotal * 4);
  for (const p of parts) {
    for (let k = p.vStart; k < p.vStart + p.vCount; k++) {
      for (let a = 0; a < 3; a++) packed[k * 4 + a] = Math.round((world[k * 3 + a] - min[a]) / step);
      packed[k * 4 + 3] = p.index;
    }
    p.center = p.min.map((m, a) => (m + p.max[a]) / 2);
    p.anchor = anchorOf(p, world);
  }

  const buffer = new InterleavedBuffer(packed, 4);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new InterleavedBufferAttribute(buffer, 3, 0, true));
  geometry.setAttribute('partIndex', new InterleavedBufferAttribute(buffer, 1, 3, false));
  geometry.setAttribute('normal', new BufferAttribute(normals, 4, true));
  geometry.setIndex(new BufferAttribute(index, 1));
  geometry.boundingSphere = new Sphere(new Vector3(0.5, 0.5, 0.5), 2);
  return { geometry, parts, packed, index, origin: min, step, extent };
}

/** Vrchol nejblíž středu části; vodicí čára tak vždy končí na povrchu. */
function anchorOf(p, world) {
  let best = p.vStart, bestD = Infinity;
  for (let k = p.vStart; k < p.vStart + p.vCount; k++) {
    const dx = world[k * 3] - p.center[0], dy = world[k * 3 + 1] - p.center[1], dz = world[k * 3 + 2] - p.center[2];
    const d = dx * dx + dy * dy + dz * dz;
    if (d < bestD) { bestD = d; best = k; }
  }
  return [world[best * 3], world[best * 3 + 1], world[best * 3 + 2]];
}
