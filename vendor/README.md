# Knihovny třetích stran

- `three/three.min.js` – three.js 0.188.0 (jádro, `GLTFLoader`, `MeshoptDecoder`), jen použité části, minifikováno.
  Licence MIT: `three/LICENSE.txt`, `three/LICENSE-meshoptimizer.txt`.
  Web žádné sestavení nepotřebuje. Nové sestavení je nutné jen při aktualizaci three.js nebo když je potřeba
  další třída (přidat do `three/entry.js`):
  `npm i three@0.188.0 esbuild && npx esbuild entry.js --bundle --minify --format=esm --legal-comments=eof --outfile=three.min.js`
- `fonts/` – Schibsted Grotesk a Literata, licence SIL OFL 1.1 (`fonts/OFL-*.txt`).
