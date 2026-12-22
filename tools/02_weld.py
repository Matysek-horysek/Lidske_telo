"""Svaření vrcholů, sjednocení orientace a hladké normály; výstup pro 03_glb.mjs.
Použití: python3 02_weld.py vstup.npz vystupni_slozka"""
import sys, json, os, numpy as np
z = np.load(sys.argv[1]); out = sys.argv[2]; os.makedirs(out, exist_ok=True)
meta = json.loads(str(z['meta'])); meshes = []; buf = bytearray(); flipped = []
for k in [f[:-2] for f in z.files if f.endswith('/v')]:
    v, t = z[k + '/v'], z[k + '/t'].astype(np.int64)
    q = np.round(v / 2e-6).astype(np.int64)
    _, idx, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
    v = v[idx]; t = inv.reshape(-1)[t]
    t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
    e = np.linalg.norm(v[t] - v[t][:, [1, 2, 0]], axis=2).max(1)      # osamělé uletělé vrcholy (hroty přes půl těla)
    bad = e > max(.04, 6 * np.percentile(e, 99))
    if 0 < bad.sum() < 40: print('odstraněné hroty', k, bad.sum()); t = t[~bad]
    a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]
    ctr = v.mean(0)
    if np.einsum('ij,ij->i', a - ctr, np.cross(b - ctr, c - ctr)).sum() < 0:
        t = t[:, ::-1]; flipped.append(k); b, c, a = v[t[:, 1]], v[t[:, 2]], v[t[:, 0]]
    fn = np.cross(b - a, c - a); n = np.zeros_like(v, dtype=np.float64)
    for i in range(3): np.add.at(n, t[:, i], fn)
    l = np.linalg.norm(n, axis=1); l[l == 0] = 1; n = (n / l[:, None]).astype(np.float32)
    meshes.append(dict(name=k, off=len(buf), nv=len(v), nt=len(t)))
    buf += v.astype('<f4').tobytes() + n.astype('<f4').tobytes() + t.astype('<u4').tobytes()
open(out + '/mesh.bin', 'wb').write(buf)
json.dump(dict(meshes=meshes, nodes=meta), open(out + '/mesh.json', 'w'))
print('meshes', len(meshes), 'tris', sum(m['nt'] for m in meshes), 'flipped', flipped)
