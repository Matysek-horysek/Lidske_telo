# Lidské tělo – interaktivní 3D atlas

3D model lidského těla jako učební pomůcka. Běží přímo v prohlížeči na mobilu i na počítači,
bez instalace a přihlašování: **https://matysek-horysek.github.io/Lidske_telo/**

## Stav

- [x] Kosterní soustava
- [ ] Svalová soustava
- [ ] Cévní soustava (tepny a žíly)
- [ ] Nervová soustava
- [ ] Vnitřní orgány
- [ ] Kvíz

Chybějící a nejisté údaje: [docs/K_OVERENI.md](docs/K_OVERENI.md).
Formát dat: [docs/FORMAT.md](docs/FORMAT.md).

## Modely a licence

3D modely nejsou vlastní. Pocházejí z těchto projektů a pro web byly převedeny, zjednodušeny a zkomprimovány:

- **Z-Anatomy** – The libre 3D atlas of anatomy, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.cs)
  (Gauthier Kervyn, Marcin Zielinski, Lluís Vinent a další), https://github.com/Z-Anatomy/Models-of-human-anatomy
- **BodyParts3D**, © The Database Center for Life Science, licencováno pod CC BY-SA 2.1 Japan
  (dnes i CC BY 4.0), https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html

Upravené modely ve složce `models/` se šíří pod stejnou licencí, **CC BY-SA 4.0**.
Knihovna [three.js](https://threejs.org) ve složce `vendor/` má licenci MIT.

## Jak spustit u sebe

Stačí libovolný statický server ve složce projektu, například `python3 -m http.server`.

## Jak znovu vytvořit modely

Potřeba je Python s balíčky `bpy` a `numpy`, Node.js a soubor `Startup.blend` ze Z-Anatomy.
V `tools/` se po `npm install` spouští postupně `01_export_blend.py`, `01b_detail_bodyparts3d.py`, `02_weld.py`, `03_glb.mjs`
a `04_check_glb.mjs`; data kontroluje `05_check_data.py`. Před každým nasazením se spouští `06_version.py`.
