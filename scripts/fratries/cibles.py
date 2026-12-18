"""Ancêtres (Sosa) dont la fratrie est à compléter : liste des cibles avec parents, lieu, fenêtre de dates.

  python3 -I cibles.py DOSSIER [--ref @I21@] [--ged EXPORT] [--siecle 1700-1799] [--gen-max 14]
                       [--sosa 52,53] [--sans-fratrie | --tous] [--limite 20]

Écrit DOSSIER/cibles.json. Une cible = un Sosa dont le père et la mère sont connus dans l'arbre (avec leurs noms),
né dans la fourchette de siècle. Par défaut seuls les Sosa sans aucun frère ni sœur dans l'arbre sont pris
(--tous : tous les Sosa, la fratrie connue sert alors à écarter les doublons).
Sont gardés pour chaque cible : naissance/baptême (année, lieu), parents (prénom, nom), mariage des parents,
fratrie connue (prénom, année), fenêtre de recherche [début, fin] et commune.
"""
import json
import os
import re
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'sources-commune'))
from gedcom import Arbre  # noqa: E402


def option(nom, defaut=None):
    return sys.argv[sys.argv.index(nom) + 1] if nom in sys.argv else defaut


dossier = sys.argv[1]
ref = option('--ref', '@I21@')
s0, s1 = [int(x) for x in option('--siecle', '1700-1799').split('-')]
gen_max = int(option('--gen-max', '14'))
sosas = {int(x) for x in option('--sosa').split(',')} if option('--sosa') else None
limite = int(option('--limite', '0'))
ged = option('--ged')
if not ged:
    tel = os.path.expanduser('~/Téléchargements')
    exports = [os.path.join(tel, f) for f in os.listdir(tel) if re.match(r'bveyckemans_.*\.(zip|ged)$', f)]
    ged = max(exports, key=os.path.getmtime)
if ged.endswith('.zip'):
    import zipfile
    with zipfile.ZipFile(ged) as z:
        nom = next(n for n in z.namelist() if n.lower().endswith('.ged'))
        os.makedirs(f'{dossier}/ged', exist_ok=True)
        z.extract(nom, f'{dossier}/ged')
        ged = f'{dossier}/ged/{nom}'
print('export :', ged)
A = Arbre(ged)


def evt(rid, *tags):
    """(date, lieu) du premier événement de ces types."""
    for b in A.blocs(rid):
        if b[0][1] in tags:
            d = ([x for _, t, x in b if t == 'DATE'] or [''])[0]
            p = ([x for _, t, x in b if t == 'PLAC'] or [''])[0]
            return d, p
    return '', ''


def annee(d):
    m = re.search(r'(\d{4})', d or '')
    return int(m[1]) if m else None


def pers(i):
    p, n = A.nom(i)
    return {'id': i, 'prenom': p, 'nom': n}


cibles = []
anc = A.ancetres(ref)
for i, s in sorted(anc.items(), key=lambda t: t[1]):
    if s == 1 or s.bit_length() > gen_max or (sosas and s not in sosas):
        continue
    pere, mere = A.parents(i)
    if not (pere and mere):
        continue
    d, lieu = evt(i, 'BIRT', 'BAPM', 'CHR')
    y = annee(d)
    if not y or not (s0 <= y <= s1) or re.search(r'\bBEF|AFT|BET\b', d):
        continue
    fam = A.v(i, 'FAMC')[0]
    freres = [c for c in A.v(fam, 'CHIL') if c != i]
    if freres and '--tous' not in sys.argv:
        continue
    md, ml = evt(fam, 'MARR')
    ym = annee(md)
    ypm, ymm = annee(evt(pere, 'BIRT', 'BAPM', 'CHR')[0]), annee(evt(mere, 'BIRT', 'BAPM', 'CHR')[0])
    # fenêtre : du mariage (ou de la naissance de la mère + 16) à la naissance de la mère + 46, bornée à ±25 ans de la cible
    debut = max([x for x in (ym, (ymm + 16) if ymm else None) if x] + [y - 25])
    fin = min([x for x in ((ymm + 46) if ymm else None, ((ypm + 70) if ypm else None)) if x] + [y + 25])
    if ym and ym > y:  # mariage postérieur : enfant naturel ou date douteuse, on garde la fenêtre large
        debut = max(y - 25, (ymm + 16) if ymm else y - 25)
    if y > fin:
        fin = y + 5
    commune = (lieu or ml).split(',')[0].strip()
    cibles.append({
        'sosa': s, 'gen': s.bit_length(), 'id': i, 'qui': pers(i), 'naissance': {'date': d, 'lieu': lieu, 'annee': y},
        'pere': pers(pere), 'mere': pers(mere), 'mariage': {'date': md, 'lieu': ml},
        'commune': commune, 'lieu': lieu or ml, 'fenetre': [debut, fin],
        'fratrie_connue': [{'prenom': A.nom(c)[0], 'annee': annee(evt(c, 'BIRT', 'BAPM', 'CHR')[0])} for c in freres],
        'sosa_pere': 2 * s, 'sosa_mere': 2 * s + 1,
    })
if limite:
    cibles = cibles[:limite]
json.dump(cibles, open(f'{dossier}/cibles.json', 'w'), ensure_ascii=False, indent=1)
print(len(cibles), 'cibles')
for c in cibles:
    print(f"Sosa {c['sosa']:>5}  {c['qui']['prenom']} {c['qui']['nom']}  {c['naissance']['annee']}  {c['commune']}  ← {c['pere']['prenom']} {c['pere']['nom']} × {c['mere']['prenom']} {c['mere']['nom']}  fenêtre {c['fenetre']}")
