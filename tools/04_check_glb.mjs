// Kontrola GLB: názvy uzlů, rozměry ve světě, shoda ID s daty. node 04_check_glb.mjs <soustava>
import fs from 'fs'; import { NodeIO, getBounds } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions'; import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready; const s = process.argv[2], root = new URL('..', import.meta.url).pathname;
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(`${root}models/${s}.glb`), nodes = doc.getRoot().listNodes().filter(n => n.getMesh());
const bad = nodes.filter(n => !/^[a-z0-9-]+__[lrm]$/.test(n.getName())).map(n => n.getName());
const b = getBounds(doc.getRoot().listScenes()[0]); console.log('uzly', nodes.length, 'špatné názvy', bad, 'rozměry', b.min.map(x => +x.toFixed(3)), b.max.map(x => +x.toFixed(3)));
const c = n => { const q = getBounds(n); return (q.min[0] + q.max[0]) / 2; };
console.log('strany prohozené:', nodes.filter(n => (n.getName().endsWith('__l') && c(n) < 0) || (n.getName().endsWith('__r') && c(n) > 0)).map(n => n.getName()));
const df = `${root}data/parts/${s}.json`; if (fs.existsSync(df)) { const d = new Set(JSON.parse(fs.readFileSync(df)).map(p => p.id)), m = new Set(nodes.map(n => n.getName().split('__')[0]));
  console.log('v modelu bez dat', [...m].filter(x => !d.has(x)), 'v datech bez modelu', [...d].filter(x => !m.has(x))); }
