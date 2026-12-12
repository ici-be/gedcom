"""Pour chaque événement encore sans résultat : registre Agatha et images où chercher.

  python3 -I localiser.py DOSSIER [MARGE]

Utilise agatha_PR.json / agatha_CS.json (agatha.py registres), la liste des images de chaque registre
(agatha.py images, appelé ici au besoin) et les liens déjà posés (ancres.json) pour estimer la position
de l'acte par interpolation de date. Écrit DOSSIER/a_lire.json : [{ n, quoi, registres: [{ bp, dossier, quoi,
images: [...] }] }], du plus probable au moins probable.
"""
import json
import os
import re
import sys
from datetime import date

ici = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ici)
import agatha  # noqa: E402
dossier = sys.argv[1]
marge = int(sys.argv[2]) if len(sys.argv) > 2 else 3
evs = json.load(open(f'{dossier}/evenements.json'))
fait = {json.loads(l)['n'] for l in open(f'{dossier}/resultats.jsonl')} if os.path.exists(f'{dossier}/resultats.jsonl') else set()
regs = [dict(r, tab=t) for t in ('PR', 'CS') for r in json.load(open(f'{dossier}/agatha_{t}.json')) if str(r['dispo']) == '1']
# un registre commun à deux paroisses (Charleroi) est listé deux fois : ne le garder qu'une fois
regs = list({(r['tab'], r['bp']): r for r in regs}.values())
ancres = json.load(open(f'{dossier}/ancres.json'))

MOTS = {'n': ('baptême', 'naissance'), 'd': ('sépulture', 'décès'), 'm': ('mariage',)}
NATURE = {'BIRT': 'n', 'BAPM': 'n', 'CHR': 'n', 'DEAT': 'd', 'BURI': 'd', 'MARR': 'm'}


def jour(d, m, y):
    return date(y, m, d).toordinal()


def images(bps):
    cache = f'{dossier}/agatha_images.json'
    F = json.load(open(cache)) if os.path.exists(cache) else {}
    manque = [b for b in bps if b not in F]
    if manque:
        agatha.images(dossier, manque)
        F = json.load(open(cache))
    return F


def tranche(rem):
    """Numéros d'actes d'un volume d'après la remarque d'Agatha (« Actes numéros 1311 à 2610 », « Vanaf akte
    nummer 2241 tot 3325 », « Tot akte nummer 3679 ») : (premier, dernier), None quand on ne sait pas."""
    if not rem or 'pag' in rem.lower():
        return None
    nb = [int(x) for x in re.findall(r'\d+', rem)]
    if len(nb) >= 2:
        return nb[0], nb[1]
    if len(nb) == 1:
        return (1, nb[0]) if re.search(r'tot|jusqu', rem, re.I) and not re.search(r'van|à partir', rem, re.I) else (nb[0], None)
    return None


def candidats(e):
    nat = NATURE.get(e['tag'][:4])
    d, m, y = e['dmy']
    out = []
    for r in regs:
        q = r['quoi'].lower()
        if not (r['de'] <= y <= r['a']) or 'illégitime' in q or 'copie' in q or 'table' in q or 'annonce' in q:
            continue
        if any(w in q for w in MOTS[nat]) or 'mélangé' in q:
            # registre civil d'une seule année, ou paroissial : préférer le plus court ; « mélangés » en dernier
            out.append((('mélangé' in q), r['a'] - r['de'], r))
    out = [r for _, _, r in sorted(out, key=lambda x: (x[0], x[1]))]
    # Grandes villes : une même année en plusieurs volumes, chacun une tranche de numéros d'actes. On en déduit
    # la période couverte par chaque volume (numéros répartis également sur l'année) et on classe les volumes
    # par distance à la date ; ceux dont la tranche est inconnue viennent après.
    annuels = [r for r in out if r['de'] == r['a'] == y and 'mélangé' not in r['quoi'].lower()]
    if len(annuels) < 2:
        # ville à plusieurs paroisses (Charleroi : Ville Basse et Ville Haute) : un registre de plus
        return out[:3]
    tr = {r['bp']: tranche(r['rem']) for r in annuels}
    total = max([b for t in tr.values() if t for b in t if b] or [0])
    j0, j1, j = jour(1, 1, y), jour(31, 12, y), jour(d, m, y)
    connus, inconnus = [], []
    for r in annuels:
        t = tr[r['bp']]
        if not t or not total:
            inconnus.append(r)
            continue
        a, b = t[0], t[1] or total
        r = dict(r, debut=round(j0 + (j1 - j0) * (a - 1) / total), fin=round(j0 + (j1 - j0) * b / total))
        connus.append((max(0, r['debut'] - j, j - r['fin']), r))
    connus.sort(key=lambda x: x[0])
    choix = [r for dist, r in connus if dist <= 20][:2] or [r for _, r in connus[:1]]
    return (choix + inconnus)[:4]


tous = [e for e in evs if e['n'] not in fait and e['dmy'] and e['tag'][:4] in NATURE]
F = images(sorted({r['bp'] for e in tous for r in candidats(e)}))
# ancres par dossier IIIF : (jour, position de l'image)
pos_ancres = {}
for a in ancres:
    m = re.search(r'/data/images/\d+/([^/]+)/(\d+_\d{4}[A-Za-z_]*)', a['lien'])
    if m and a['dmy']:
        pos_ancres.setdefault(m[1], []).append((jour(*a['dmy']), m[2]))

sortie = []
for e in tous:
    regs_e = []
    for r in candidats(e):
        f = F.get(r['bp'])
        if not f or not f['images']:
            continue
        ims = f['images']
        j = jour(*e['dmy'])
        pts = sorted((jj, ims.index(i)) for jj, i in pos_ancres.get(f['dossier'], []) if i in ims)
        # bornes : début et fin du registre
        deb, fin = jour(1, 1, r['de']), jour(31, 12, r['a'])
        dedans = [p for p in pts if deb < p[0] < fin]
        # période estimée d'un volume (tranche de numéros), si les repères déjà posés ne la contredisent pas
        if 'debut' in r and all(r['debut'] - 15 <= p[0] <= r['fin'] + 15 for p in dedans):
            deb, fin = min([r['debut']] + [p[0] - 1 for p in dedans]), max([r['fin']] + [p[0] + 1 for p in dedans])
        pts = [(deb, 0)] + dedans + [(fin, len(ims) - 1)]
        k = next(i for i in range(1, len(pts)) if pts[i][0] >= j or i == len(pts) - 1)
        (j0, i0), (j1, i1) = pts[k - 1], pts[k]
        est = min(len(ims) - 1, max(0, round(i0 + (i1 - i0) * (j - j0) / max(1, j1 - j0))))
        mg = marge if (i1 - i0) < 40 or len(pts) > 2 else marge * 2
        regs_e.append({'bp': r['bp'], 'dossier': f['dossier'], 'quoi': f"{r['quoi']} {r['de']}-{r['a']}" + (f" ({r['rem']})" if r.get('rem') else ''),
                       'estimation': ims[est], 'images': ims[max(0, est - mg): est + mg + 1]})
    sortie.append({'n': e['n'], 'registres': regs_e})
json.dump(sortie, open(f'{dossier}/a_lire.json', 'w'), ensure_ascii=False, indent=1)
print(len(sortie), 'événements à lire ;', sum(1 for s in sortie if not s['registres']), 'sans registre Agatha')
for s in sortie[:5]:
    print(s['n'], [(r['quoi'], r['estimation'], len(r['images'])) for r in s['registres']])
