"""Tableau final des klappers : nom / Sosa / frères et sœurs candidats (date, parents lus) / lien de la page du klapper.

  python3 -I tables_tableau.py DOSSIER   → DOSSIER/tables_tableau.md
Lit DOSSIER/cibles.json et DOSSIER/tables_resultats.jsonl (une ligne par candidat, ou « aucun », ou la cible).
Les candidats « douteux » sont marqués « ? ». Un klapper sans parents rend des homonymes : à confirmer sur le registre.
"""
import json
import sys
from collections import defaultdict

d = sys.argv[1]
cibles = {c['sosa']: c for c in json.load(open(f'{d}/cibles.json'))}
res = defaultdict(list)
for l in open(f'{d}/tables_resultats.jsonl'):
    r = json.loads(l)
    res[r['sosa']].append(r)
L = ['| Nom | Sosa | Frères et sœurs candidats | Page du klapper |', '|---|---|---|---|']
vides = []
for s in sorted(res):
    c = cibles.get(s)
    if not c:
        continue
    cands = [r for r in res[s] if not r.get('aucun') and not r.get('cible')]
    cible = next((r for r in res[s] if r.get('cible')), None)
    nom = f"{c['qui']['prenom']} {c['qui']['nom']} ({c['naissance']['annee']}, {c['commune']})"
    if not cands:
        motif = next((r.get('motif', '') for r in res[s] if r.get('aucun')), '')
        vides.append(f"- Sosa {s} {nom} : {motif}")
        continue
    def f(r):
        p = r.get('parents_lus', '')
        p = '' if (not p or p.startswith('non indiqu')) else f" — {p}"
        return f"{r['enfant'].split(' ' + c['qui']['nom'].split()[-1])[0]} {r['date']}{p}{' ?' if r.get('douteux') else ''}"
    liens = sorted({r['src'] for r in cands if r.get('src')})
    L.append(f"| {nom} | {s} | {'<br>'.join(f(r) for r in cands)} | " + '<br>'.join(f'[film {cands[0]["film"]}, img {r["image"]}]({r["src"]})' for r in {x['src']: x for x in cands if x.get('src')}.values()) + ' |')
L += ['', '## Sans frère ni sœur dans le klapper', ''] + vides
open(f'{d}/tables_tableau.md', 'w').write('\n'.join(L) + '\n')
print('\n'.join(L))
