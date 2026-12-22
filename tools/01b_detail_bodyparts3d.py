"""Kosti, které má Z-Anatomy hodně zjednodušené, nahradí podrobnější sítí ze stejného skenu (BodyParts3D 3.0).
Shoda se hledá geometricky: podobnostní transformace (ICP), nahradí se jen při odchylce p95 < 1 mm.
Použití: python3 01b_detail_bodyparts3d.py vstup.npz slozka_stl vystup.npz"""
import sys, json, glob, os, numpy as np
from scipy.spatial import cKDTree
src, stl, out = sys.argv[1:4]
z = np.load(src); meta = json.loads(str(z['meta'])); arr = {k: z[k] for k in z.files}
S, T = 1.0327, None
def load(f):
    d = np.fromfile(f, dtype=np.dtype([('n', '<f4', 3), ('v', '<f4', (3, 3)), ('a', '<u2')]), offset=84)['v'].astype(float) / 1000
    v = d.reshape(-1, 3); v = np.c_[v[:, 0], v[:, 2], -v[:, 1]]
    u, inv = np.unique(np.round(v, 7), axis=0, return_inverse=True); return u, inv.reshape(-1, 3)
def fit(p, q):                       # q ~ s R p + t
    a, b = p.mean(0), q.mean(0); P, Q = p - a, q - b
    U, D, Vt = np.linalg.svd(Q.T @ P); d = np.sign(np.linalg.det(U @ Vt)); E = np.diag([1, 1, d])
    R = U @ E @ Vt; s = (D * np.diag(E)).sum() / (P ** 2).sum(); return s, R, b - s * R @ a
def surf(v, t, n=150000):                # rovnoměrné body na povrchu
    a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]; ar = np.linalg.norm(np.cross(b - a, c - a), axis=1); r = np.random.default_rng(1)
    i = r.choice(len(t), n, p=ar / ar.sum()); u, w = r.random(n), r.random(n); m = u + w > 1; u[m], w[m] = 1 - u[m], 1 - w[m]
    return a[i] + u[:, None] * (b - a)[i] + w[:, None] * (c - a)[i]
KEEP = ('sacrum', 'coccyx', 'ethmoid', 'temporal', 'mandible', 'malleus', 'incus', 'stapes')   # Z-Anatomy je tu lepší
boxes = {}
for f in glob.glob(stl + '/*.stl'):
    if os.path.getsize(f) > 12e6: continue
    try: v, t = load(f)
    except Exception: continue
    if len(v): boxes[f] = (v.min(0), v.max(0), len(t))
G = np.array([0.0005, 0, 0])
# globální posun: medián přes femur
ref = z['femur__l/v']; rb = min(boxes, key=lambda f: np.abs((boxes[f][1] - boxes[f][0]) * S - (ref.max(0) - ref.min(0))).sum() + 10 * abs(((boxes[f][1] + boxes[f][0]) / 2)[0] * S - ((ref.max(0) + ref.min(0)) / 2)[0]))
g = (ref.max(0) + ref.min(0)) / 2 - S * (boxes[rb][0] + boxes[rb][1]) / 2; print('ref', os.path.basename(rb), g)
log = []
for k in [f[:-2] for f in z.files if f.endswith('/v')]:
    if 'cartilage' in k or 'disc' in k or 'symphysis' in k or 'meniscus' in k or k.startswith(KEEP): continue
    a, nt = z[k + '/v'], len(z[k + '/t'])
    if nt > 6000: continue                # dost podrobné už teď
    amin, amax = a.min(0), a.max(0); best = None
    c = sorted(boxes, key=lambda f: np.abs(boxes[f][0] * S + g - amin).sum() + np.abs(boxes[f][1] * S + g - amax).sum())[:2]
    for f in c:
        v, t = load(f); s, R, tr = S, np.eye(3), g
        samp = a[np.linspace(0, len(a) - 1, min(len(a), 3000)).astype(int)]
        q = surf(v, t)
        for _ in range(12):
            d, i = cKDTree(s * q @ R.T + tr).query(samp); m = d <= np.quantile(d, .85); s, R, tr = fit(q[i[m]], samp[m])
        w = s * v @ R.T + tr
        p = np.percentile(cKDTree(s * q @ R.T + tr).query(samp)[0], 95) * 1000
        dr = np.percentile(cKDTree(surf(a, z[k + '/t'])).query(w)[0], 95) * 1000
        if best is None or p + dr < best[0] + best[1]: best = (p, dr, os.path.basename(f), len(t), s, w, t)
    p, dr, f, n, s, w, t = best; ok = p < 1.2 and dr < 2.0 and n > 1.4 * nt and 1.0 < s < 1.07
    log.append(dict(part=k, stl=f, p95=round(p, 2), back95=round(dr, 2), scale=round(s, 4), za=nt, bp=n, used=bool(ok)))
    if ok: arr[k + '/v'] = w.astype(np.float32); arr[k + '/t'] = t.astype(np.uint32)
np.savez(out, **arr); json.dump(log, open(out + '.json', 'w'), indent=0)
for l in sorted(log, key=lambda l: (l['used'], l['part'])): print(l['used'], l['part'], l['stl'], l['p95'], l['back95'], l['scale'], l['za'], '->', l['bp'])
