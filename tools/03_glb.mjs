// Zjednodušení, kvantizace a meshopt komprese -> GLB + zápis do models/manifest.json
// Použití: node 03_glb.mjs <slozka z 02> <soustava> <chyba v mm> [min. počet trojúhelníků na část]
import fs from 'fs';
import { Document, NodeIO, Logger } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { quantize, reorder } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
const [dir, system, errMm = '0.25', minTri = '300'] = process.argv.slice(2);
await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const root = new URL('..', import.meta.url).pathname;
const { meshes, nodes } = JSON.parse(fs.readFileSync(dir + '/mesh.json')); const raw = fs.readFileSync(dir + '/mesh.bin');
const bin = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length);
const doc = new Document(); doc.setLogger(new Logger(Logger.Verbosity.WARN));
const buffer = doc.createBuffer(), scene = doc.createScene(system), byName = {}, tris = {};
for (const m of meshes) {
  let pos = new Float32Array(bin, m.off, m.nv * 3), nor = new Float32Array(bin, m.off + m.nv * 12, m.nv * 3);
  let idx = new Uint32Array(bin, m.off + m.nv * 24, m.nt * 3);
  if (m.nt > +minTri) {
    const target = Math.floor(+minTri) * 3;
    [idx] = MeshoptSimplifier.simplify(idx, pos, 3, target, +errMm / 1000, ['ErrorAbsolute']);
  }
  const [remap, n] = MeshoptSimplifier.compactMesh(idx = new Uint32Array(idx));
  const p2 = new Float32Array(n * 3), n2 = new Float32Array(n * 3);
  for (let i = 0; i < remap.length; i++) { const r = remap[i]; if (r === 0xffffffff) continue;
    for (let k = 0; k < 3; k++) { p2[r * 3 + k] = pos[i * 3 + k]; n2[r * 3 + k] = nor[i * 3 + k]; } }
  const prim = doc.createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(p2).setBuffer(buffer))
    .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(n2).setBuffer(buffer))
    .setIndices(doc.createAccessor().setArray(n < 65535 ? new Uint16Array(idx) : idx).setBuffer(buffer));
  byName[m.name] = doc.createMesh(m.name).addPrimitive(prim); tris[m.name] = idx.length / 3;
}
let total = 0;
for (const n of nodes) {
  const node = doc.createNode(`${n.id}__${n.side}`).setMesh(byName[n.mesh]); total += tris[n.mesh];
  if (n.matrix) { const M = n.matrix, a = []; for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) a.push(Math.abs(M[r][c]) < 1e-7 ? 0 : M[r][c]); node.setMatrix(a); }
  scene.addChild(node);
}
await doc.transform(reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ quantizePosition: 14, quantizeNormal: 8, quantizationVolume: 'mesh' }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const file = `models/${system}.glb`; await io.write(root + file, doc);
const mf = root + 'models/manifest.json', man = fs.existsSync(mf) ? JSON.parse(fs.readFileSync(mf)) : {};
man[system] = { file, bytes: fs.statSync(root + file).size, triangles: total, nodes: nodes.length };
fs.writeFileSync(mf, JSON.stringify(man, null, 2) + '\n'); console.log(man[system], 'unikátních trojúhelníků', Object.values(tris).reduce((a, b) => a + b, 0));
