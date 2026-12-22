"""Sestaví seznam částí (co se v atlasu dá vybrat) ze seznamu objektů Z-Anatomy.
Slučuje hlavy svalů, drobné větve a řezy do celků, které se učí pod jedním názvem.
Použití: python3 00_parts.py dump.json TA2.csv vystupni_slozka"""
import json, re, sys, collections
dump, tacsv, out = sys.argv[1:4]
D = json.load(open(dump)); TA = {}
for line in open(tacsv, encoding='utf-8-sig'):
    p = line.strip().strip('"').split(';')
    if len(p) > 3 and re.match(r'\d+(\*\d+)?$', p[0]): TA.setdefault(p[1].strip().lower(), (p[0], p[2].strip()))
slug = lambda s: re.sub(r'[^a-z0-9]+', '-', s.lower().replace("'", '')).strip('-')

M = {}   # soustava -> [(název celku, regex na název objektu)]
M['muscular'] = [
 ('Pectoralis major muscle', r'.*pectoralis major muscle\)?$'), ('Deltoid muscle', r'.* of deltoid muscle$'), ('Trapezius muscle', r'.* of trapezius muscle$'),
 ('Biceps brachii muscle', r'.*head of biceps brachii$'), ('Triceps brachii muscle', r'.*head of triceps brachii$'), ('Biceps femoris muscle', r'.*head of biceps femoris$'),
 ('Gastrocnemius muscle', r'.*head of gastrocnemius$'), ('Adductor magnus', r'Adductor magnus|\(Adductor minimus\)'), ('Digastric muscle', r'.* of digastric muscle$'),
 ('Masseter muscle', r'.*part of masseter$'), ('Lateral pterygoid muscle', r'.*head of lateral pterygoid muscle$'), ('Orbicularis oculi muscle', r'.*part of orbicularis oculi$'),
 ('Flexor pollicis brevis', r'.*head of flexor pollicis brevis$'), ('Adductor pollicis', r'.*head of adductor pollicis$'), ('Adductor hallucis', r'.*head of adductor hallucis$'),
 ('Flexor hallucis brevis', r'.*head of flexor hallucis brevis$'), ('Pronator teres', r'.*head of pronator teres$'), ('Flexor carpi ulnaris', r'.*head of flexor carpi ulnaris$'),
 ('Extensor carpi ulnaris', r'.*head of extensor carpi ulnaris$'), ('Flexor digitorum superficialis', r'.*head of flexor digitorum superficialis$'),
 ('Extensor digitorum longus', r'(Tendon of )?[Ee]xtensor digitorum longus$'), ('Cricothyroid muscle', r'.*part of cricothyroid muscle$'), ('Thyro-arytenoid muscle', r'.*part of thyro-arytenoid muscle$'),
 ('Arytenoid muscle', r'Transverse arytenoid muscle|Ary-epiglottic part.*'), ('Crico-arytenoid muscles', r'.*crico-arytenoid muscle$'),
 ('Levator ani', r'Iliococcygeus muscle|Pubo-analis muscle|Pubococcygeus muscle|Tendinous arch of levator ani'), ('Iliocostalis muscle', r'Iliocostalis .*'), ('Longissimus muscle', r'Longissimus .*'),
 ('Spinalis muscle', r'Spinalis .*'), ('Semispinalis muscle', r'Semispinalis .*'), ('Multifidus muscle', r'Multifidus .*'), ('Splenius muscle', r'Splenius .*'), ('Interspinales muscles', r'Interspinales .*'),
 ('Lateral intertransversarii lumborum muscles', r'.*intertransversarii.*'), ('Levatores costarum', r'Levatores .*'), ('Thoracolumbar fascia', r'.*thoracolumbar fascia$'),
 ('Extensor retinaculum of ankle', r'.*extensor retinaculum of ankle$'), ('Patellar retinaculum', r'x^')]
X = {}
X['muscular'] = r'.*[Bb]ursae?\b.*|.*[Tt]endon sheath.*|.*[Ss]ynovial sheath.*|.*fibrous sheath.*|.*septum.*|.*tarsus$|Muscular system|(Antebrachial|Brachial|Deltoid|Dorsal|Crural|Piriformis|Popliteal|Clavipectoral|Pectoral|Diaphragmatic|Iliopsoas|Transversalis|Investing abdominal|Masseteric|Superficial layer of temporal|Superficial investing cervical) ?.*fascia.*|Fascia lata|.*patellar retinaculum|.*fibular retinaculum|Superficial transverse.*|Iliopectineal arch|Common tendinous ring|Trochlea of superior.*'

M['arterial'] = [
 ('Common carotid artery', r'(Left|Right) common carotid artery'), ('Subclavian artery', r'(Left|Right) subclavian artery'), ('Renal artery', r'(Left|Right) renal artery|.*branch of renal artery'),
 ('Testicular artery', r'(Left|Right) testicular artery'), ('Right coronary artery', r'Right coronary artery|Right inferolateral branch.*'), ('Anterior interventricular artery', r'Anterior interventricular artery|Septal branches of anterior interv.*'),
 ('Pulmonary trunk', r'Pulmonary trunk|Bifurcation of pulmonary trunk'), ('Right pulmonary artery', r'Right pulmonary artery|.*arter(y|ies) of right lung$'), ('Left pulmonary artery', r'Left pulmonary artery|.*arter(y|ies) of left lung$'),
 ('Middle cerebral artery', r'.*middle cerebral artery.*|Middle cerebral artery.*|Anterior temporal branch|Artery of (pre)?central sulcus|Prefrontal artery|Posterior parietal artery|Posterior temporal branch|Temporo-occipital branch|Branch to angular gyrus|Distal lateral striate.*|Proximal lateral striate.*|Lateral frontobasal artery|Postcentral arterial branch'),
 ('Anterior cerebral artery', r'Anterior cerebral artery|Callosomarginal artery|.*branches of anterior cerebral artery|Pericallosal artery|Frontal branches of callosomarginal artery'),
 ('Posterior cerebral artery', r'Posterior cerebral artery|Lateral occipital artery|Medial occipital artery|Parieto-occipital artery'), ('Basilar artery', r'Basilar artery|.*branches of basilar artery'),
 ('Cerebellar arteries', r'.*cerebellar artery$'), ('Ophthalmic artery', r'Ophthalmic artery|.*ethmoidal artery|Central retinal artery|Lacrimal artery|.*ciliary arteries|Supra-orbital artery|Supratrochlear artery'),
 ('Facial artery', r'Facial artery|Angular artery|.*labial artery$|Submental artery'), ('Middle meningeal artery', r'.*middle meningeal artery|Middle meningeal artery'),
 ('Maxillary artery', r'Maxillary artery|.*deep temporal artery|\?x|Artery of pterygoid canal|Buccal artery|Descending palatine artery|Greater palatine artery|Infra-orbital artery|.*sphenopalatine artery\.?|Posterior superior alveolar artery'),
 ('Inferior alveolar artery', r'.*nferior alveolar artery'), ('Superficial temporal artery', r'.*superficial temporal artery|Superficial temporal artery|Transverse facial artery'),
 ('Transverse cervical artery', r'.*ransverse cervical artery\)?'), ('Internal thoracic artery', r'Internal thoracic artery|Musculophrenic artery'), ('Subscapular artery', r'Subscapular artery|Circumflex scapular artery|Thoracodorsal artery'),
 ('Thoraco-acromial artery', r'.*horaco-acromial artery'), ('Circumflex humeral arteries', r'.*circumflex humeral artery'), ('Deep brachial artery', r'Deep brachial artery|(Middle|Radial) collateral artery'),
 ('Ulnar collateral arteries', r'.*ulnar collateral artery'), ('Ulnar artery', r'Ulnar artery|\(Ulnar recurrent artery\)|Dorsal carpal branch of ulnar artery'), ('Radial artery', r'Radial artery|.*branch of radial artery'),
 ('Interosseous arteries of forearm', r'.*interosseous artery'), ('Dorsal arteries of hand', r'Dorsal carpal anastomosis|Dorsal metacarpal arteries|Dorsal digital arteries of hand'), ('Deep palmar arch', r'Deep palmar arch|Palmar metacarpal arteries'),
 ('Palmar digital arteries', r'.*palmar digital arteries'), ('Posterior intercostal arteries', r'.*intercostal arter(y|ies)'), ('Ileocolic artery', r'.*leocolic artery|Appendicular artery'), ('Left colic artery', r'.*eft colic artery'),
 ('Phrenic arteries', r'.*phrenic arter(y|ies)'), ('Pancreaticoduodenal arteries', r'.*pancreaticoduodenal artery'), ('Internal iliac artery', r'Internal iliac artery|.*division of internal iliac artery'),
 ('Iliolumbar artery', r'.*liolumbar artery'), ('Internal pudendal artery', r'Internal pudendal artery|.*artery of penis'), ('External pudendal arteries', r'.*external pudendal artery'), ('Circumflex femoral arteries', r'.*circumflex femoral artery'),
 ('Genicular arteries', r'.*genicular artery|Patellar anastomosis'), ('Posterior tibial artery', r'.*osterior tibial artery'), ('Fibular artery', r'.*ibular artery'), ('Dorsal arteries of foot', r'Arcuate artery|Lateral tarsal artery|Dorsal metatarsal arteries|Dorsal digital arteries of foot|Deep plantar artery'),
 ('Medial plantar artery', r'.*edial plantar artery'), ('Plantar arch', r'Plantar arch|.*lantar metatarsal arteries|.*lantar digital arteries')]
X['arterial'] = r'Intrarenal.*|Anterior spinal artery|Marginal artery'
M['venous'] = [
 ('Brachiocephalic vein', r'(Left|Right) brachiocephalic vein'), ('Subclavian vein', r'(Left|Right) subclavian vein'), ('Renal vein', r'(Left|Right) renal vein'), ('Testicular vein', r'(Left|Right) testicular vein'),
 ('Inferior vena cava', r'Inferior vena cava.*'), ('Pulmonary veins', r'.*pulmonary vein$|.*vein of (left|right) lung$'), ('Cardiac veins', r'\?+|Great cardiac vein|Middle cardiac vein|Inferior vein of left ventricle.*'),
 ('Hemi-azygos vein', r'(Accessory hemi|Hemi)-azygos vein'), ('Ascending lumbar and subcostal veins', r'(Left|Right) (ascending lumbar|subcostal) vein'), ('Superior intercostal vein', r'(Left|Right) superior intercostal vein'),
 ('Facial vein', r'Facial vein|Common facial vein|Angular vein|.*labial veins?|Submental vein'), ('Retromandibular vein', r'.*etromandibular vein|Maxillary veins|Superficial temporal veins'), ('Ophthalmic veins', r'.*ophthalmic vein'),
 ('Petrosal sinuses', r'.*petrosal sinus'), ('Cavernous sinus', r'Cavernous sinus|.*intercavernous sinus|Basilar venous plexus'), ('Internal thoracic veins', r'Internal thoracic veins|Musculophrenic veins|Superior epigastric veins'),
 ('Subscapular vein', r'Subscapular vein|Circumflex scapular vein|Thoracodorsal vein'), ('Circumflex humeral veins', r'.*circumflex humeral vein'), ('Venous palmar arches', r'.*venous palmar arch|Palmar digital veins'),
 ('Dorsal venous network of hand', r'Dorsal venous network of hand|Dorsal digital veins of hand'), ('Colic veins', r'.*colic vein'), ('Gastro-omental veins', r'.*gastro-omental vein'), ('Internal iliac vein', r'Internal iliac vein|Lateral sacral veins'),
 ('Gluteal veins', r'.*gluteal veins'), ('Internal pudendal vein', r'Internal pudendal vein|.*veins? of penis'), ('Circumflex femoral veins', r'.*circumflex femoral veins'), ('Deep femoral vein', r'Deep femoral vein|Perforating veins'),
 ('Dorsal veins of foot', r'Dorsal venous arch of foot|Dorsal metatarsal veins|Dorsal digital veins of foot|Intercapitular veins of foot'), ('Plantar veins', r'.*lantar.*vein.*|Plantar venous arch')]
X['venous'] = r'Intrarenal.*|Right superior phrenic vein'
M['nervous'] = [
 ('Frontal lobe', r'(Superior|Middle) frontal gyrus|.*inferior frontal gyrus|.*frontal sulcus|Orbital.*|Paracentral.*|Olfactory sulcus|Precentral sulcus.*|Straight gyrus.*|Transverse frontopolar.*|Lat_Fis-ant.*'),
 ('Parietal lobe', r'Angular gyrus|Precuneus|Intraparietal sulcus|Postcentral sulcus|Superior parietal lobule|Supramarginal gyrus|Subparietal sulcus|Sulcus interm_prim-Jensen|Parieto-occipital sulcus'),
 ('Temporal lobe', r'(Inferior|Middle) temporal gyrus|Lateral occipitotemporal gyrus|Medial occipitotemporal.*|Occipitotemporal sulcus.*|.*temporal sulcus|Superior temporal gyrus.*|Temporal (plane|pole)|Transverse temporal gyri|Collateral sulcus|Lat_Fis-post|Posterior transverse collateral sulcus'),
 ('Occipital lobe', r'Calcarine sulcus|Cuneus|.*occipital gyr(us|i).*|Lingual gyrus|Lunate sulcus|Occipital pole|.*occipital sulcus\*?'), ('Insula', r'Insula.*|Circular sulcus of insula'),
 ('Cingulate gyrus', r'Cingulate.*'), ('Cerebellar hemisphere', r'(Anterior|Posterior) quadrangular lobule|Biventral lobule|Gracile lobule|.*semilunar lobule|Tonsil of cerebellum|Flocculus|Peduncle of flocculus|Wing of central lobule'),
 ('Vermis of cerebellum', r'Central lobule|Culmen|Declive|Folium of vermis|Lingula of cerebellum|Nodule of vermis|Pyramis of vermis|Tuber of vermis|Uvula of vermis'),
 ('Colliculi of midbrain', r'(Inferior|Superior) colliculus'), ('Medulla oblongata', r'Medulla oblongata|Olive|Pyramid of medulla oblongata'), ('Midbrain', r'Midbrain|Base of peduncle|Interpeduncular fossa|Superior cerebellar peduncle'), ('Lentiform nucleus', r'Lentiform nucleus|Putamen|Globus pallidus'),
 ('Geniculate bodies', r'.*geniculate body'), ('Optic chiasm and tract', r'Optic (chiasm|tract)'), ('Fornix', r'Fornix'),
 ('Spinal cord', r'White matter of spinal cord|(Anterior|Posterior) horn of spinal cord|Lateral intermediate substance'), ('Roots of spinal nerves', r'.*root of spinal nerve|Spinal ganglion'),
 ('Trigeminal nerve (V)', r'Trigeminal nerve.*|.*root of trigeminal nerve'), ('Maxillary nerve', r'.*axillary nerve(?<!Axillary nerve)(?<!of axillary nerve)'), ('Mandibular nerve', r'.*mandibular nerve|Buccal nerve'), ('Inferior alveolar nerve', r'Inferior alveolar nerve|Mental nerve|Nerve to mylohyoid muscle'),
 ('Vestibulocochlear nerve (VIII)', r'Vestibulocochlear nerve.*|Cochlear nerve|Vestibular nerve'), ('Brachial plexus', r'.*brachial plexus|Subclavian nerve'), ('Subscapular nerves', r'.*subscapular nerve'), ('Pectoral nerves', r'.*pectoral nerve'),
 ('Axillary nerve', r'Axillary nerve|.*branches of axillary nerve|Superior lateral brachial cutaneous nerve'), ('Musculocutaneous nerve', r'Musculocutaneous nerve|Lateral antebrachial cutaneous nerve'),
 ('Radial nerve', r'Radial nerve|.*branch(es)? of radial nerve|Inferior lateral brachial cutaneous nerve|Posterior antebrachial cutaneous nerve|Posterior interosseous nerve of forearm'),
 ('Ulnar nerve', r'Ulnar nerve|.*branch(es)? of ulnar nerve'), ('Median nerve', r'Median nerve|.*branch(es)? of median nerve.*|Anterior interosseous nerve of forearm'), ('Medial antebrachial cutaneous nerve', r'.*edial antebrachial cutaneous nerve'),
 ('Sympathetic trunk', r'Sympathetic trunk|Ganglia of sympathetic trunk|Sympathetic nerves'), ('Genitofemoral nerve', r'.*enitofemoral nerve'), ('Obturator nerve', r'.*bturator nerve'), ('Femoral nerve', r'Femoral nerve|.*branches of femoral nerve'),
 ('Saphenous nerve', r'.*aphenous nerve'), ('Posterior femoral cutaneous nerve', r'.*osterior femoral cutaneous nerve'), ('Nerves to deep gluteal muscles', r'Nerve to (piriformis|quadratus femoris) muscle'),
 ('Deep fibular nerve', r'.*eep fibular nerve'), ('Superficial fibular nerve', r'.*uperficial fibular nerve|.*dorsal cutaneous nerve of foot'), ('Medial plantar nerve', r'.*edial plantar nerve'), ('Lateral plantar nerve', r'.*ateral plantar nerve'),
 ('Sural nerve', r'Sural nerve|Sural communicating.*|Medial sural cutaneous nerve'), ('Lacrimal ducts', r'.*acrimal canaliculus|Lacrimal sac|Nasolacrimal duct'), ('Ciliary body', r'Ciliary body-curve'), ('Internal ear', r'Cochlea|Vestibule')]
X['nervous'] = r'Nucleus .*|.*nucle(us|i)( .*)?(?<!Caudate nucleus)(?<!Lentiform nucleus)(?<!Red nucleus)|.*tract$(?<!Optic tract)|.*fasciculus.*|Nervous system.*|Central canal.*|.*of eyeball$(?<!ic body of eyeball)|.*axis.*|Zonular.*|Spinal reticular.*|Septum pellucidum|Stria .*|Posterior commissure|Hippocampal commissure|Anterior commissure|White matter of telencephalon|Aqueduct.*|Suspensory.*|Vitreous.*|Meridian.*|Equator.*'
M['organs'] = [
 ('Liver', r'Liver|.*segment of liver.*'), ('Parotid gland', r'.*arotid gland\)?|Parotid duct'), ('Submandibular gland', r'Submandibular (gland|duct)'), ('Penis', r'Corpus .* of penis|Glans penis'), ('Pancreas', r'Pancreas|.*ancreatic duct'),
 ('Hypophysis', r'.*hypophysis'), ('Bronchi of right lung', r'(Right|Middle|Intermediate) .*bronchus|Middle lobar bronchus|Intermediate bronchus|.*bronchus of right lung.*'), ('Bronchi of left lung', r'Left .*bronchus|.*bronchus of left lung.*'), ('Parathyroid glands', r'.*parathyroid gland'),
 ('Pharynx', r'Laryngopharynx|Nasopharynx|Oropharynx'), ('Small intestine', r'Jejunum'), ('Thymus', r'.*lobe of thymus'), ('Kidney', r'Kidney'), ('Ductus deferens', r'Ductus deferens|Ejaculatory duct'),
 ('Aortic valve', r'.*coronary leaflet'), ('Pulmonary valve', r'.*pulmonary valve'), ('Right atrioventricular valve', r'.*leaflet of right atrioventricular valve'), ('Left atrioventricular valve', r'.*leaflet of left atrioventricular valve'), ('Papillary muscles', r'.*papillary muscle.*'),
 ('Lymph nodes of head', r'Mastoid nodes|Occipital nodes|.*parotid nodes|Infra-auricular nodes|Pre-auricular nodes|Bucinator node|Mandibular node|Nasolabial node'),
 ('Lymph nodes of neck', r'.*cervical nodes|.*jugular nodes?|Jugulodigastric node|Pretracheal nodes|Thyroid nodes|Retropharyngeal nodes|Submandibular nodes|Submental nodes|Supraclavicular nodes'),
 ('Axillary lymph nodes', r'.*axillary nodes|Infraclavicular nodes|Interpectoral nodes'), ('Lymph nodes of upper limb', r'Brachial nodes|Cubital nodes|Supratrochlear nodes'),
 ('Thoracic lymph nodes', r'Brachiocephalic nodes|.*tracheobronchial nodes|Juxta-oesophageal nodes|.*pericardial nodes|Node of .*|Paratracheal thoracic nodes|Intercostal nodes|Parasternal nodes|Prevertebral nodes|.*diaphragmatic nodes|Intrapulmonary nodes'),
 ('Inguinal lymph nodes', r'.*inguinal nodes?\)?'), ('Lymph nodes of lower limb', r'.*popliteal nodes|\((Anterior tibial|Fibular|Posterior tibial) node\)'),
 ('Pelvic lymph nodes', r'.*iliac nodes|.*lacunar node\)|Obturator nodes|.*gluteal nodes|.*sacral nodes|Subaortic nodes|.*vesical nodes|Pararectal nodes'), ('Abdominal lymph nodes', r'.*nodes?\)?$')]
X['organs'] = r'(Visceral systems|Lymphoid organs|Pharynx|.* taenia|Pleura|Urethra x|Mesocolon|Meso-appendix|.* omentum|Mucosa of nasal cavity|Renal pelvis x)'
SYS = lambda c: {'4': 'muscular', '7': 'nervous', '8': 'organs', '6': 'organs'}.get(c[0])
res = {k: collections.OrderedDict() for k in M}
for o in D:
    if not o['cols'] or o['v'] <= 2 and o['type'] == 'MESH': continue
    c = o['cols'][0]
    if c[:2] not in ('4:', '5:', '6:', '7:', '8:'): continue
    m = re.match(r'(.*?)(?:\.(l|r|g|j|i|t|s))?$', o['name']); n, s = m[1].strip(), m[2] or 'm'
    if s in 'gjits' or (o['type'] == 'MESH' and o['f'] <= 1): continue
    if n == '(Ulnar recurrent artery)': pass
    if c[0] == '5':
        low = n.lower()
        sy = 'organs' if re.search(r'leaflet|papillary|atrium|ventricle$', low) and 'vein' not in low else 'venous' if re.search(r'\bveins?\b|sinus|vena|venous|\?\?\?', low) and 'artery of' not in low else 'arterial'
        if n == 'Artery of central sulcus' or 'sulcus' in low: sy = 'arterial'
    else: sy = SYS(c)
    if re.fullmatch(X[sy], n): continue
    name = next((k for k, r in M[sy] if re.fullmatch(r, n)), None)
    if s == 'm' and name and (q := re.match(r'(Left|Right) ', n)) and name in ('Common carotid artery', 'Subclavian artery', 'Renal artery', 'Testicular artery', 'Brachiocephalic vein', 'Subclavian vein', 'Renal vein', 'Testicular vein', 'Ascending lumbar and subcostal veins', 'Superior intercostal vein'): s = q[1][0].lower()
    if n in ('Iliocostalis colli muscle', 'Descending branch of lateral circumflex femoral artery', 'Common plantar digital branches of medial plantar nerve', 'Cochlear nerve') and s == 'm': s = 'l' if o['loc'][0] >= 0 else 'r'; 
    if n == 'Iliocostalis colli muscle' and not o['name'].endswith('.r'): s = 'l'
    if n == 'Descending branch of lateral circumflex femoral artery' and not o['name'].endswith('.l'): s = 'r'
    if n == 'Common plantar digital branches of medial plantar nerve' and not o['name'].endswith('.l'): s = 'r'
    if n == 'Cochlear nerve' and not o['name'].endswith('.l'): s = 'r'
    name = name or n.strip('()')
    e = res[sy].setdefault(slug(name), dict(id=slug(name), en=name, obj={}, parent=o['parent']))
    e['obj'].setdefault(s, []).append(o['name'])
for sy, r in res.items():
    L = []
    for e in r.values():
        if 'm' in e['obj'] and len(e['obj']) > 1 or e['id'].startswith('bronchi-'): e['obj'] = {'m': [n for v in e['obj'].values() for n in v]}
        t = TA.get(e['en'].lower()) or TA.get(re.sub(r' muscle$', '', e['en'].lower())) or TA.get(e['en'].lower() + ' muscle')
        e['ta2'] = t; L.append(e)
    json.dump(L, open(f'{out}/{sy}_parts.json', 'w'), ensure_ascii=False, indent=1)
    print('\n##', sy, len(L)); print(' | '.join(e['id'] + ('' if e['ta2'] else '*') + '[' + ''.join(sorted(e['obj'])) + (str(sum(map(len, e['obj'].values()))) if sum(map(len, e['obj'].values())) > 2 else '') + ']' for e in L))
