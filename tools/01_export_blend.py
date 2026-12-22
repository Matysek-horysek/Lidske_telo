"""Export vybraných objektů ze Z-Anatomy (Startup.blend) do mezisouboru .npz.
Použití: python3 -I 01_export_blend.py Startup.blend seznam.json vystup.npz
seznam.json: [{"id": "femur", "obj": {"l": ["Femur.l", ...], "r": [...]}, "subsurf": 1}]
Souřadnice se převádějí do glTF (+Y nahoru, tělo hledí do +Z). Zrcadlené páry sdílejí síť."""
import bpy, sys, json, numpy as np
from mathutils import Matrix

blend, lst, out = sys.argv[1:4]
bpy.ops.wm.open_mainfile(filepath=blend, use_scripts=False, load_ui=False)
AX = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))
parts = json.load(open(lst))
objs = bpy.data.objects

for p in parts:                             # [název, počet ploch] ze starého formátu -> [název]
    p['obj'] = {s: [n for n in v if isinstance(n, str)] for s, v in p['obj'].items()}
wanted = [n for p in parts for v in p['obj'].values() for n in v]
for n in wanted:
    o = objs[n]
    if o.type == 'CURVE' and max(len(q.points) + len(q.bezier_points) for q in o.data.splines) > 2:
        o.data.resolution_u = min(o.data.resolution_u, 4); o.data.bevel_resolution = min(o.data.bevel_resolution, 1); o.data.use_fill_caps = True
    o.hide_viewport = False
    for m in o.modifiers:
        if m.type == 'SUBSURF':
            m.levels = min(m.levels, 1)
            m.show_viewport = True
dg = bpy.context.evaluated_depsgraph_get()
dg.update()

def evalmesh(name):
    ev = objs[name].evaluated_get(dg)
    me = ev.to_mesh(preserve_all_data_layers=False, depsgraph=dg)
    me.calc_loop_triangles()
    v = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', v)
    t = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', t)
    ev.to_mesh_clear()
    if len(t): return v.reshape(-1, 3), t.reshape(-1, 3)
    return v.reshape(-1, 3), t.reshape(-1, 3)

def key(name):
    o = objs[name]
    return (o.data.name, tuple((m.type, m.show_viewport) for m in o.modifiers))

arr, meta, empty = {}, [], []
for p in parts:
    seen = {}
    for side in sorted(p['obj']):
        names = p['obj'][side]
        if len(names) > 1:                  # víc objektů pod jedním názvem -> jedna síť
            vs, ts, n0 = [], [], 0
            mirrored = side == 'r' and 'l' in p['obj'] and sorted(map(key, names)) == sorted(map(key, p['obj']['l']))
            if mirrored:
                a, b = (next(n for n in p['obj'][s] if key(n) == key(names[0])) for s in 'lr')
                R = (AX @ objs[b].matrix_world) @ (AX @ objs[a].matrix_world).inverted()
                if abs(R[0][0] + 1) < 1e-3 and abs(R[1][1] - 1) < 1e-3 and abs(R[2][2] - 1) < 1e-3:
                    meta.append(dict(id=p['id'], side=side, mesh=f"{p['id']}__l", matrix=[list(r) for r in R])); continue
            for name in names:
                v, t = evalmesh(name)
                if not len(t): empty.append(name); continue
                m = np.array(AX @ objs[name].matrix_world); v = v @ m[:3, :3].T + m[:3, 3]
                if np.linalg.det(m[:3, :3]) < 0: t = t[:, ::-1]
                vs.append(v); ts.append(t + n0); n0 += len(v)
            if not vs: continue
            mid = f"{p['id']}__{side}"
            arr[mid + '/v'] = np.concatenate(vs).astype(np.float32); arr[mid + '/t'] = np.concatenate(ts).astype(np.uint32)
            meta.append(dict(id=p['id'], side=side, mesh=mid, matrix=None)); continue
        name = names[0]
        o = objs[name]; M = AX @ o.matrix_world
        k = key(name)
        if k in seen:                       # sdílená síť -> jen transformace
            src, M0 = seen[k]
            meta.append(dict(id=p['id'], side=side, mesh=src, matrix=[list(r) for r in (M @ M0.inverted())]))
            continue
        v, t = evalmesh(name)
        if len(t) == 0: empty.append(name); continue
        m = np.array(M); v = v @ m[:3, :3].T + m[:3, 3]
        if np.linalg.det(m[:3, :3]) < 0: t = t[:, ::-1]
        mid = f"{p['id']}__{side}"
        arr[mid + '/v'] = v.astype(np.float32); arr[mid + '/t'] = t.astype(np.uint32)
        seen[k] = (mid, M.copy())
        meta.append(dict(id=p['id'], side=side, mesh=mid, matrix=None))
arr['meta'] = np.array(json.dumps(meta))
np.savez(out, **arr)
print('RESULT meshes', (len(arr) - 1) // 2, 'nodes', len(meta), 'empty', empty)
