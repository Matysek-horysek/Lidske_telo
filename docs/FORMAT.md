# Společný formát dat

Tento soubor je závazný pro modely, data i rozhraní. Kdo mění formát, mění i tento soubor.

## Struktura repozitáře

```
index.html                  jediná stránka aplikace (žádný build, čisté ES moduly)
css/app.css
js/*.js                     rozhraní, 3D prohlížeč, vyhledávání, kvíz
vendor/three/               three.js a doplňky (uložené lokálně, žádné CDN)
models/manifest.json        seznam modelů, velikosti, počty trojúhelníků
models/<soustava>.glb       geometrie jedné soustavy
data/systems.json           soustavy a jejich skupiny
data/parts/<soustava>.json  názvy a popisy částí
data/sources.json           zdroje, na které se odkazují části
docs/K_OVERENI.md           seznam chybějících a nejistých údajů
tools/                      skripty pro převod modelů a kontrolu dat
```

Všechny cesty jsou relativní (web běží v podadresáři `/Lidske_telo/`).

## ID

- ID části = anglický název ze Z-Anatomy převedený na `kebab-case`: `Hip bone` → `hip-bone`.
- ID je jedinečné v celém atlasu a stejné v modelu i v datech.
- Uzel v GLB = `<id>__<strana>`, strana je `l` (levá), `r` (pravá), `m` (nepárová / střed).
  Příklad: `femur__l`, `femur__r`, `sacrum__m`. Levá a pravá strana je z pohledu těla.
- Jedna položka v datech popisuje obě strany.

## Model (GLB)

- glTF 2.0, jednotky metry, +Y nahoru, tělo se dívá do +Z, levá strana těla je na +X.
- Komprese `EXT_meshopt_compression` + `KHR_mesh_quantization`. Atributy jen `POSITION` a `NORMAL`.
- Uzel nese transformaci (kvantizace); zrcadlené páry sdílejí jednu síť a jeden z uzlů má
  zápornou determinantu matice, takže při zapékání je nutné otočit pořadí vrcholů trojúhelníku.
- Bez textur. Barvu určuje aplikace podle `tissue`.

`models/manifest.json`:

```json
{ "skeletal": { "file": "models/skeletal.glb", "bytes": 0, "triangles": 0, "nodes": 0 } }
```

Soustava, která v manifestu není, se v aplikaci ukáže jako „připravujeme“ a nejde zapnout.

## data/systems.json

```json
[ { "id": "skeletal", "cs": "Kosterní soustava", "short": "Kosti", "la": "Systema skeletale",
    "color": "#e9dcc3",
    "groups": [ { "id": "lebka", "cs": "Lebka" } ] } ]
```

Pevná ID soustav: `skeletal`, `muscular`, `arterial`, `venous`, `nervous`, `organs`.
Tepny a žíly jsou samostatné soubory, v rozhraní spolu tvoří cévní soustavu.

## data/parts/<soustava>.json

Pole objektů:

| klíč | typ | význam |
|---|---|---|
| `id` | string | viz výše |
| `system` | string | ID soustavy |
| `group` | string | ID skupiny ze `systems.json` |
| `tissue` | string | `bone`, `cartilage`, `tooth`, `disc`, `muscle`, `tendon`, `artery`, `vein`, `nerve`, `organ` |
| `en` | string | anglický název ze Z-Anatomy |
| `cs` | string \| null | český název |
| `csAlt` | string[] | česká synonyma (hledají se) |
| `la` | string \| null | latinský název podle TA2 |
| `laAlt` | string[] | latinská synonyma, starší tvary běžné v českých učebnicích |
| `color` | string | nepovinné: vlastní barva části `#rrggbb` (hlavně orgány a části mozku) |
| `paired` | bool | je vlevo i vpravo |
| `fn` | string \| null | stručná funkce, 1–2 věty |
| `origin`, `insertion`, `innervation` | string \| null | jen svaly |
| `from`, `supplies` | string \| null | jen tepny: odkud vede, co zásobuje |
| `drains`, `to` | string \| null | jen žíly: odkud sbírá krev, kam ústí |
| `sources` | string[] | klíče ze `data/sources.json` |
| `unsure` | string[] | názvy polí, která jsou vyplněná, ale nejistá |
| `quiz` | bool | vhodné do kvízu (viditelné, rozlišitelné) |

Pravidla:

- Atlas je orientační pomůcka. Kostra je ověřená podle zdrojů; ostatní soustavy jsou sepsané ze všeobecných
  znalostí anatomie, mají `sources: []` nebo `["ta2"]` a aplikace na to upozorňuje.
- **Nic se nevymýšlí.** Co autor neví = `null`; co ví nejistě, zapíše a pole uvede v `unsure`.
- Klíče nepatřící k soustavě se vynechávají. `null` znamená „údaj má existovat, ale chybí“;
  aplikace u něj ukáže „údaj zatím není ověřený“.
- Český název začíná malým písmenem v základním tvaru („kost stehenní“); první písmeno zvětší aplikace.

## data/sources.json

```json
{ "ta2": { "title": "Terminologia Anatomica 2 (FIPAT)", "url": "https://..." } }
```
