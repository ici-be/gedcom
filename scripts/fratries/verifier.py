"""Prépare la lecture des registres pour départager les candidats des klappers (sources-commune, Agatha).

  python3 -I verifier.py DOSSIER COMMUNE SOSA[,SOSA…]

Crée DOSSIER/<COMMUNE>/ : lance selection.py (ancres = liens déjà posés dans la commune, qui servent de repères), puis remplace
evenements.json par un événement de baptême (BAPM) par candidat à date exacte de DOSSIER/tables_resultats.jsonl (candidats
« cible » et « douteux » exclus), avec les parents de la cible comme parents attendus. Ensuite, dans ce dossier :
agatha.py registres, localiser.py, lots.py, puis lecture avec consigne_verif.md.
Les candidats sans date exacte lisible sont listés dans DOSSIER/<COMMUNE>/sans_date.json.
"""
import json
import os
import re
import subprocess
import sys

ici = os.path.dirname(os.path.abspath(__file__))
sc = os.path.join(ici, '..', 'sources-commune')
base, commune, sosas = sys.argv[1], sys.argv[2], {int(x) for x in sys.argv[3].split(',')}
d = f'{base}/{commune}'
os.makedirs(d, exist_ok=True)
subprocess.run([sys.executable, '-I', 'selection.py', d, commune, '--portee', 'fratrie'], cwd=sc, check=True, capture_output=True)
cibles = {c['sosa']: c for c in json.load(open(f'{base}/cibles.json'))}
MOIS = {'jan': 1, 'janv': 1, 'feb': 2, 'feb.': 2, 'fév': 2, 'févr': 2, 'mar': 3, 'meert': 3, 'mars': 3, 'maart': 3, 'apr': 4, 'avr': 4, 'april': 4,
        'mai': 5, 'may': 5, 'mei': 5, 'jun': 6, 'juin': 6, 'juni': 6, 'jul': 7, 'juil': 7, 'juli': 7, 'jul.': 7, 'aug': 8, 'août': 8, 'aout': 8,
        'sep': 9, '7bre': 9, '7bris': 9, 'sept': 9, 'oct': 10, '8bre': 10, '8bris': 10, 'nov': 11, '9bre': 11, '9bris': 11, 'dec': 12, 'déc': 12, 'xbre': 12, '10bre': 12, 'xber': 12}


def parse(txt):
    m = re.match(r'(\d{4})-(\d\d)-(\d\d)', txt)
    if m:
        return [int(m[3]), int(m[2]), int(m[1])]
    m = re.match(r'\s*(\d{1,2})\s+([^\s\d]+?)\.?\s+(\d{4})', txt)
    if m and m[2].lower() in MOIS:
        return [int(m[1]), MOIS[m[2].lower()], int(m[3])]
    return None


evs, sans = [], []
for l in open(f'{base}/tables_resultats.jsonl'):
    r = json.loads(l)
    if r['sosa'] not in sosas or r.get('aucun') or r.get('cible') or r.get('douteux'):
        continue
    c = cibles[r['sosa']]
    dmy = parse(str(r['date']))
    if not dmy:
        sans.append(r)
        continue
    pre = r['enfant'].split()[0]
    evs.append({'id': f"cand{r['sosa']}_{len(evs)}", 'tag': 'BAPM', 'date': f'{dmy[0]} {dmy[1]} {dmy[2]}', 'dmy': dmy, 'rel': f"candidat fratrie de Sosa {r['sosa']}",
                'lieu': commune, 'commune': commune, 'kind': 'ind', 'sosa_cible': r['sosa'], 'src_klapper': r.get('src'), 'enfant_klapper': r['enfant'],
                'qui': {'id': None, 'prenom': pre, 'nom': c['pere']['nom']}, 'sexe': '?', 'pere': c['pere'], 'mere': c['mere'], 'conjoints': []})
for n, e in enumerate(evs):
    e['n'] = n
json.dump(evs, open(f'{d}/evenements.json', 'w'), ensure_ascii=False, indent=1)
json.dump(sans, open(f'{d}/sans_date.json', 'w'), ensure_ascii=False, indent=1)
print(commune, len(evs), 'candidats à lire,', len(sans), 'sans date exacte')
