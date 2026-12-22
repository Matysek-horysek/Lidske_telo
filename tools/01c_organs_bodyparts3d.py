"""Ledviny a tenké střevo přímo z BodyParts3D (ledviny v Z-Anatomy vycházejí z modelu s licencí jen pro nekomerční užití).
Použití: python3 01c_organs_bodyparts3d.py organs.npz slozka_BodyParts3D_data organs.npz"""
import sys, json, numpy as np
src, B, out = sys.argv[1:4]
z = np.load(src); arr = {k: z[k] for k in z.files}; meta = json.loads(str(z['meta']))
def stl(fma):
    d = np.fromfile(f'{B}/stl/{fma}.stl', dtype=np.dtype([('n', '<f4', 3), ('v', '<f4', (3, 3)), ('a', '<u2')]), offset=84)['v'].astype(float) / 1000
    v = d.reshape(-1, 3); v = np.c_[v[:, 0], v[:, 2], -v[:, 1]] * 1.0331 + [-0.0004, 0.0137, -0.1011]
    u, i = np.unique(np.round(v, 7), axis=0, return_inverse=True); return u, i.reshape(-1, 3)
def drop(pid):
    global meta
    meta = [m for m in meta if m['id'] != pid]
    for k in [k for k in arr if k.startswith(pid + '__')]: del arr[k]
for side, fma in (('l', 'FMA7205'), ('r', 'FMA7204')):
    v, t = stl(fma); o = z[f'kidney__{side}/v']; v += (o.min(0) + o.max(0)) / 2 - (v.min(0) + v.max(0)) / 2   # na místo, kam vedou cévy
    arr[f'kidney__{side}/v'], arr[f'kidney__{side}/t'] = v.astype(np.float32), t.astype(np.uint32)
drop('renal-pelvis'); drop('small-intestine')
for pid, fma in (('jejunum', 'FMA7207'), ('ileum', 'FMA7208')):
    v, t = stl(fma); arr[pid + '__m/v'], arr[pid + '__m/t'] = v.astype(np.float32), t.astype(np.uint32)
    meta.append(dict(id=pid, side='m', mesh=pid + '__m', matrix=None)); print(pid, len(t), v.min(0), v.max(0))
arr['meta'] = np.array(json.dumps(meta)); np.savez(out, **arr)
