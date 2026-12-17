"""Registres paroissiaux par l'index de Rivierenland : retrouve l'image Agatha de chaque acte d'après sa date et son nom.

  python3 -I rivierenland_paroisses.py D [LIEU]   (LIEU : filtre sur le chemin de l'index, défaut « Mechelen »)

Lit D/evenements.json (événements datés avant 1797) et, s'il existe, D/indications.json (fiches DWV : date et graphie de l'acte).
Écrit D/paroisses_riv.json : { n: [{score, nom, chemin, src}] }, les meilleurs noms du jour d'abord. À faire confirmer à la lecture.
"""
import difflib
import json
import os
import re
import sys
import unicodedata
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rivierenland as R

T = {'BAPM': 'dopen', 'CHR': 'dopen', 'BIRT': 'dopen', 'DEAT': 'begrafenissen', 'BURI': 'begrafenissen', 'MARR': 'huwelijken'}


def mots(s):
    s = unicodedata.normalize('NFD', s.lower().replace('ij', 'y'))
    return ' '.join(sorted(re.sub(r'[^a-z ]', '', s).split()))


def chercher(e, fiches, lieu):
    p = lambda x: f"{x['prenom']} {x['nom']}" if x else ''
    noms = [p(e[k]) for k in ('qui', 'mari', 'femme') if e.get(k)]
    dates = {tuple(e['dmy'])}
    for t in fiches[:1]:
        m, d = re.search(r'paroisse [^:]+ : (.*?)(?:, |$| \()', t), re.search(r'du (\d+)/(\d+)/(\d+)', t)
        if d:
            dates.add(tuple(map(int, d.groups())))
        if m and 'DIFFÉRENTE' not in t:
            noms += m[1].split(' × ')
    out = {}
    for d in dates:
        for h in R.cherche(f"Parochieregisters ({T[e['tag'][:4]]})", DateField1='%02d/%02d/%d' % d)['Entities'] or []:
            ch, nom = h.get('BreadCrumb') or '', h.get('Samenvatting') or ''
            f = re.search(r'(\d+_\d+_\d+_\d+_\d+)_(\w+)\.jpg', ch)
            if not f or lieu not in ch:
                continue
            s = max(difflib.SequenceMatcher(None, mots(a), mots(b)).ratio() for a in noms for b in nom.split(' & '))
            if s >= .55:
                out[ch, nom] = {'score': round(s, 2), 'nom': nom, 'chemin': ch, 'src': f'https://agatha.arch.be/data/images/{f[1][:3]}/{f[1]}/{f[2]}'}
    return sorted(out.values(), key=lambda x: -x['score'])[:3]


if __name__ == '__main__':
    D, lieu = sys.argv[1], (sys.argv[2:] or ['Mechelen'])[0]
    ind = json.load(open(f'{D}/indications.json')) if os.path.exists(f'{D}/indications.json') else {}
    res = {}
    for e in json.load(open(f'{D}/evenements.json')):
        if not e.get('dmy') or not all(e['dmy']) or e['dmy'][2] >= 1797 or e['tag'][:4] not in T:
            continue
        r = res[e['n']] = chercher(e, ind.get(str(e['n']), []), lieu)
        print(e['n'], e['tag'], e['date'], '=>', (r[0]['score'], r[0]['nom'], r[0]['src']) if r else 'rien', flush=True)
    json.dump(res, open(f'{D}/paroisses_riv.json', 'w'), ensure_ascii=False, indent=1)
    print(len(res), 'événements,', sum(1 for r in res.values() if r and r[0]['score'] >= .9), 'au nom presque exact')
