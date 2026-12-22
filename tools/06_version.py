"""Zvýší verzi webu v index.html (vzhled, skripty, data i modely najednou), aby prohlížeče
nemíchaly staré soubory z mezipaměti s novými. Spustit před každým nasazením: python3 tools/06_version.py"""
import re, glob, json, os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
s = open('index.html').read(); n = int(re.search(r'css/app\.css\?v=(\d+)', s)[1]) + 1
s = re.sub(r'css/app\.css\?v=\d+', f'css/app.css?v={n}', s)
mods = sorted(glob.glob('js/**/*.js', recursive=True)) + ['vendor/three/three.min.js']
im = '<script type="importmap">' + json.dumps({'imports': {'./' + m: f'./{m}?v={n}' for m in mods}}) + '</script>\n'
s = re.sub(r'<script type="importmap">.*?</script>\n', '', s, flags=re.S)
s = s.replace('<link rel="modulepreload"', im + '<link rel="modulepreload"', 1)
s = re.sub(r'(rel="modulepreload" href="|type="module" src=")([^"?]+)(\?v=\d+)?"', rf'\1\2?v={n}"', s)
open('index.html', 'w').write(s); print('verze', n)
