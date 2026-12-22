# Lidské tělo – interaktivní 3D atlas

3D model lidského těla jako učební pomůcka. Běží přímo v prohlížeči na mobilu i na počítači,
bez instalace a přihlašování: **https://matysek-horysek.github.io/Lidske_telo/**

## Co umí

- Kosti, svaly, tepny, žíly, nervy s mozkem a vnitřní orgány: zapínání, průhlednost, skrývání, izolace.
- Karta s českým a latinským názvem a stručným popisem, vyhledávání.
- Režim učení s kvízem.

Atlas je **orientační pomůcka**. Kostra je ověřená podle zdrojů, popisy ostatních soustav jsou sepsané
ze všeobecných znalostí anatomie a před zkouškou je potřeba je porovnat s učebnicí.

Chybějící a nejisté údaje: [docs/K_OVERENI.md](docs/K_OVERENI.md).
Formát dat: [docs/FORMAT.md](docs/FORMAT.md).

## Modely a licence

3D modely nejsou vlastní. Pocházejí z těchto projektů a pro web byly převedeny, zjednodušeny a zkomprimovány:

- **Z-Anatomy** – The libre 3D atlas of anatomy, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.cs)
  (Gauthier Kervyn, Marcin Zielinski, Lluís Vinent a další), https://github.com/Z-Anatomy/Models-of-human-anatomy
- **BodyParts3D**, © The Database Center for Life Science, licencováno pod CC BY-SA 2.1 Japan
  (dnes i CC BY 4.0), https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html

- Podle autorů Z-Anatomy obsahuje soubor i upravené modely *Cranial Nerves and Foramina* (University of Dundee, CAHID, CC BY 4.0),
  *Brainder* a *White matter* (University of Washington) a *Anatomy of the Inner Ear* (University of Dundee School of Medicine,
  **CC BY-NC-SA 4.0, jen nekomerční užití**) – z něj vychází vnitřní ucho a možná i sluchové kůstky.
- Ledviny, tenké střevo a řada kostí jsou přímo z BodyParts3D.

Upravené modely ve složce `models/` se šíří pod stejnou licencí, **CC BY-SA 4.0**.
Knihovna [three.js](https://threejs.org) ve složce `vendor/` má licenci MIT.

## Jak spustit u sebe

Stačí libovolný statický server ve složce projektu, například `python3 -m http.server`.

## Jak znovu vytvořit modely

Potřeba je Python s balíčky `bpy` a `numpy`, Node.js a soubor `Startup.blend` ze Z-Anatomy.
V `tools/` se po `npm install` spouští postupně `00_dump.py` a `00_parts.py` (seznam částí), `01_export_blend.py`, `01b_detail_bodyparts3d.py` (kosti) a `01c_organs_bodyparts3d.py` (orgány), `02_weld.py`, `03_glb.mjs`
a `04_check_glb.mjs`; data kontroluje `05_check_data.py`. Před každým nasazením se spouští `06_version.py`.
