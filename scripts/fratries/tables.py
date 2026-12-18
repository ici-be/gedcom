"""Lots de lecture des klappers (tables alphabétiques de baptêmes) FamilySearch pour des cibles.

  python3 -I tables.py DOSSIER CATALOGUE.json [--sosa 594,603]

CATALOGUE.json : sortie de `node ../sources-commune/fs_catalogue.mjs CATALOGUE.json Commune…`. Pour chaque cible de
DOSSIER/cibles.json dont la commune est au catalogue, cherche les films dont le contenu mentionne un klapper / une table de
baptêmes (Klapper op dopen, Tables de baptêmes…) couvrant la fenêtre de la cible, et écrit DOSSIER/lot_tables_<sosa>.json :
cible, parents, graphies à chercher, films (dgs, contenu). Les cibles sans table sont listées en sortie.
"""
import json
import os
import re
import sys

dossier, cat = sys.argv[1], sys.argv[2]
sosas = {int(x) for x in sys.argv[sys.argv.index('--sosa') + 1].split(',')} if '--sosa' in sys.argv else None
catalogue = json.load(open(cat))
TABLE = re.compile(r'(alfabetische )?tafels op (dopen|doop)|klapper[s]? op (dopen|doop)|klapper[s]? op dopen|tables? de bapt|tables? (alphab|des bapt)|index.*(dopen|bapt)', re.I)
for c in json.load(open(f'{dossier}/cibles.json')):
    if sosas and c['sosa'] not in sosas:
        continue
    films = {}
    for f in catalogue.get(c['commune'], []):
        for m in re.finditer(r'((?:Alfabetische )?[Tt]afels op [^-]*?|Klappers? op [^-]*?|Tables? de [^-]*?)(\d{4})-(\d{4})', f['contenu']):
            if TABLE.search(m[1]) and int(m[2]) <= c['fenetre'][0] + 10 and int(m[3]) >= c['fenetre'][1] - 10:
                films[f['dgs']] = {'dgs': f['dgs'], 'contenu': f['contenu'], 'cote': m[0].strip()}
    if not films:
        print('Sosa', c['sosa'], c['commune'], ': pas de table au catalogue')
        continue
    lot = {'sosa': c['sosa'], 'cible': f"{c['qui']['prenom']} {c['qui']['nom']}", 'naissance': c['naissance'], 'commune': c['commune'],
           'pere': c['pere'], 'mere': c['mere'], 'fenetre': c['fenetre'], 'fratrie_connue': c['fratrie_connue'],
           'films': list(films.values())}
    json.dump(lot, open(f"{dossier}/lot_tables_{c['sosa']}.json", 'w'), ensure_ascii=False, indent=1)
    print('Sosa', c['sosa'], c['commune'], ':', [(f['dgs'], f['cote']) for f in films.values()])
