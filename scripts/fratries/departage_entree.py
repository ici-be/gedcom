"""Prépare DOSSIER/departage_entree.json : candidats « probable » et « à trancher » de manquants.json, en texte compact,
pour le sous-agent de départage (Haiku). Un item = une cible avec ses candidats numérotés.

  python3 -I departage_entree.py DOSSIER
Le sous-agent écrit DOSSIER/departage.json : [{"sosa", "n", "verdict": "oui|non|peut-être", "raison"}] ; trier.py --departage le lit.
"""
import json
import sys

d = sys.argv[1]
out = []
for s in json.load(open(f'{d}/manquants.json')):
    c = [t for t in s['manquants'] if t['niveau'] != 'sûr']
    if not c:
        continue
    out.append({'sosa': s['sosa'], 'cible': f"{s['nom']} né(e) vers {s['naissance']} à {s['commune']}",
                'parents_arbre': f"{s['pere']} × {s['mere']}", 'fenetre': s['fenetre'],
                'candidats': [{'n': i, 'enfant': t['nom'], 'date': t['date_texte'] or t['annee'], 'lieu': t['lieu'],
                               'parents_fs': t['parents'], 'niveau': t['niveau']} for i, t in enumerate(c)]})
json.dump(out, open(f'{d}/departage_entree.json', 'w'), ensure_ascii=False, indent=1)
print(len(out), 'cibles,', sum(len(o['candidats']) for o in out), 'candidats')
