"""Kontrola dat proti docs/FORMAT.md. Použití: python3 tools/05_check_data.py"""
import json, glob, os, re, collections
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); err = []
S = {s['id']: s for s in json.load(open(R + '/data/systems.json'))}; src = json.load(open(R + '/data/sources.json')); ids = set()
base = {'id', 'system', 'group', 'tissue', 'en', 'cs', 'csAlt', 'la', 'laAlt', 'paired', 'fn', 'sources', 'unsure', 'quiz'}
extra = {'muscular': {'origin', 'insertion', 'innervation'}, 'arterial': {'from', 'supplies'}, 'venous': {'drains', 'to'}}
for f in sorted(glob.glob(R + '/data/parts/*.json')):
    sy = os.path.basename(f)[:-5]; d = json.load(open(f)); names = collections.Counter(); nul = 0
    for p in d:
        i = p.get('id'); keys = base | extra.get(sy, set()) | ({'color'} & set(p))
        if set(p) != keys: err.append((i, 'klíče', set(p) ^ keys))
        if i in ids: err.append((i, 'duplicitní id'))
        ids.add(i)
        if p['system'] != sy or p['group'] not in {g['id'] for g in S[sy]['groups']}: err.append((i, 'soustava/skupina', p['group']))
        for k in p['sources']:
            if k not in src: err.append((i, 'zdroj', k))
        for k, v in p.items():
            if v is None: nul += 1
            if isinstance(v, str) and (not v.strip() or v != v.strip() or re.search(r'  |\bs s|\bz z|\bv v', v)): err.append((i, k, v))
        if p['cs']: names[p['cs'].lower()] += 1
        if not p['cs'] and p['quiz']: err.append((i, 'v kvízu bez českého názvu'))
    err += [(n, 'stejný český název') for n, c in names.items() if c > 1]
    print(sy, 'částí', len(d), 'prázdných údajů', nul, 'nejistých', sum(len(p['unsure']) for p in d), 'v kvízu', sum(p['quiz'] for p in d))
print('chyby:', err or 'žádné')
