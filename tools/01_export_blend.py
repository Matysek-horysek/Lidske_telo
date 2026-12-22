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

wanted = [n for p in parts for side in p['obj'].values() for n in ([side[0]] if isinstance(side[-1], (int, float)) else side)]
for n in wanted:
    o = objs[n]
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
    return v.reshape(-1, 3), t.reshape(-1, 3)

def key(name):
    o = objs[name]
    return (o.data.name, tuple((m.type, m.show_viewport) for m in o.modifiers))

arr, meta, empty = {}, [], []
for p in parts:
    seen = {}
    for side in sorted(p['obj']):
        val = p['obj'][side]
        name = val[0]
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
