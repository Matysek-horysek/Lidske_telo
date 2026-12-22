import bpy,sys,json
bpy.ops.wm.open_mainfile(filepath=sys.argv[1],use_scripts=False,load_ui=False)
dg=None
out=[]
top={}
def walk(c,path):
    for o in c.objects: top.setdefault(o.name,[]).append(path+'/'+c.name)
    for k in c.children: walk(k,path+'/'+c.name)
walk(bpy.data.scenes[0].collection,'')
for o in bpy.data.objects:
    if o.type not in('MESH','CURVE'): continue
    d=o.data
    out.append(dict(name=o.name,type=o.type,data=d.name,users=d.users,cols=[p.replace('/Scene Collection/','') for p in top.get(o.name,[])],
     v=len(d.vertices) if o.type=='MESH' else sum(len(s.points)+len(s.bezier_points) for s in d.splines),
     f=len(d.polygons) if o.type=='MESH' else 0,
     mods=[(m.type,m.show_viewport) for m in o.modifiers],mats=[m.name if m else None for m in d.materials],
     parent=o.parent.name if o.parent else None,loc=[round(x,3) for x in o.matrix_world.translation],props={k:str(o[k])[:80] for k in o.keys()},hide=o.hide_viewport))
json.dump(out,open(sys.argv[2],'w'),ensure_ascii=False,indent=0)
print('TEXTS',len(bpy.data.texts),[t.name for t in bpy.data.texts][:60])
print('UNITS',bpy.data.scenes[0].unit_settings.scale_length)
