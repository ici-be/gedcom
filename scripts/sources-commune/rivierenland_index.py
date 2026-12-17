"""Rapproche les événements d'état civil de l'index de Rivierenland (Malines, Lierre, Duffel, Willebroek), par date.

  python3 -I rivierenland_index.py DOSSIER [AN_MIN]        (AN_MIN : 1796 par défaut)

Pour chaque naissance, décès ou mariage de DOSSIER/evenements.json : tous les actes indexés à la date exacte (puis à 1, 2
et 3 jours près si rien ne convient), comparés par le nom et le prénom, graphies et traductions comprises ; à défaut,
recherche du nom dans l'année et les deux voisines.
Écrit DOSSIER/resultats_index_riv.jsonl (date exacte, nom et prénom concordants, acte unique) et
DOSSIER/rivierenland_revoir.txt (le reste, avec les candidats, à trancher en lisant l'image). Cache : riv_cache.json.
L'index ne donne ni parents ni conjoint, et une recherche à la date J rend aussi J+1 : même les « sûrs » sont à confirmer sur
l'image (rivierenland.py acte ID NOM DEST, lots de 20 à un lecteur). Malines, série 5 : 218 « sûrs » sur 218 confirmés.
Ne pas laisser resultats_index_riv.jsonl dans le dossier que lit geneanet.mjs avant ce contrôle.
"""
import difflib
import importlib.util
import json
import os
import re
import sys
import unicodedata
from datetime import date, timedelta

ICI = os.path.dirname(os.path.abspath(__file__))
s = importlib.util.spec_from_file_location('riv', f'{ICI}/rivierenland.py')
riv = importlib.util.module_from_spec(s)
s.loader.exec_module(riv)
D = sys.argv[1]
an_min = int(sys.argv[2]) if len(sys.argv) > 2 else 1796
TYPE = {'BIRT': 'Geboorteakte', 'DEAT': 'Overlijdensakte', 'MARR': 'Huwelijksakte'}
PRENOMS = [g.split() for g in (
    'jean joannes johannes jan joes', 'pierre petrus pieter peeter', 'guillaume guilielmus gulielmus willem guillelmus', 'louis ludovicus lodewijk',
    'francois franciscus frans', 'corneille cornelius cornelis', 'jacques jacobus jacob', 'joseph josephus jozef', 'antoine antonius anthonius',
    'philippe philippus', 'henri henricus hendrik henry', 'charles carolus karel', 'rombaut rumoldus romuldus', 'gilles egidius aegidius', 'marie maria',
    'jeanne joanna johanna', 'catherine catharina catherina', 'elisabeth elizabeth isabelle isabella', 'therese theresia teresia', 'anne anna', 'barbe barbara',
    'francoise francisca', 'louise ludovica', 'etienne stephanus', 'laurent laurentius', 'mathieu matheus mattheus', 'nicolas nicolaus', 'michel michael',
    'andre andreas', 'martin martinus', 'georges georgius', 'guillelmine guilielmina wilhelmina', 'colette coleta', 'cecile caecilia cecilia', 'lucie lucia',
    'dominique dominicus', 'edouard eduardus', 'alphonse alphonsus', 'auguste augustus', 'augustin augustinus', 'victoire victoria', 'remi remigius', 'josse judocus',
    'petronille petronilla', 'jacqueline jacoba', 'josephine josepha', 'marguerite margareta margaretha', 'gerard gerardus', 'theodore theodorus', 'leonard leonardus')]
GROUPE = {p: i for i, g in enumerate(PRENOMS) for p in g}


def net(t):
    t = unicodedata.normalize('NFKD', t or '').encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z ]', ' ', t)


def nom_net(t):
    t = re.sub(r'[^a-z]', '', net(t))
    for a, b in (('ij', 'y'), ('ck', 'k'), ('cx', 'x'), ('ks', 'x'), ('ae', 'a'), ('ee', 'e'), ('oo', 'o'), ('gh', 'g'), ('y', 'i'), ('dt', 't'), ('th', 't'), ('z', 's'), ('c', 'k'), ('ph', 'f'), ('v', 'f')):
        t = t.replace(a, b)
    return re.sub(r'(.)\1', r'\1', t)


def prenoms_net(t):
    return {GROUPE.get(p, p[:5]) for p in net(t).split() if len(p) > 1}


def note(nom, prenom, texte):
    """Compare à « Nom Prénom » (une seule chaîne dans l'index) : meilleure coupe, donc (ressemblance du nom, prénoms communs)."""
    m = re.sub(r'\(.*?(\)|$)', ' ', texte).split() or texte.split()
    mieux = (0, 0)
    for k in range(1, len(m) + 1):
        r = difflib.SequenceMatcher(None, nom_net(nom), nom_net(' '.join(m[:k]))).ratio()
        c = len(prenoms_net(prenom) & prenoms_net(' '.join(m[k:])))
        mieux = max(mieux, (round(r, 2), c))
    return mieux


def comparer(e, texte):
    if e['kind'] == 'fam':
        a, _, b = texte.partition(' & ')
        x, y = note(e['mari']['nom'], e['mari']['prenom'], a), note(e['femme']['nom'], e['femme']['prenom'], b)
        return min(x[0], y[0]), min(x[1], y[1]), max(x[0], y[0])
    r = note(e['qui']['nom'], e['qui']['prenom'], texte)
    return r[0], r[1], r[0]


CACHE = f'{D}/riv_cache.json'
cache = json.load(open(CACHE)) if os.path.exists(CACHE) else {}


def chercher(typ, **f):
    k = json.dumps([typ, f], sort_keys=True)
    if k not in cache:
        for essai in range(4):
            try:
                cache[k] = [[x['BestandId'], x['CollectieId'], x['BreadCrumb'].split(' > ', 1)[-1], x['Samenvatting'] or ''] for x in riv.cherche(typ, n=100, **f)['Entities'] or []]
                break
            except Exception as err:  # réseau
                print('erreur', repr(err)[:120], file=sys.stderr)
                riv.time.sleep(20 * (essai + 1))
        else:
            return []
        json.dump(cache, open(CACHE, 'w'), ensure_ascii=False)
    return cache[k]


lien = lambda c: f'https://www.genealogischebronnenrivierenland.be/Databank?bestandid={c[0]}&collectieid={c[1]}'  # noqa: E731
surs, revoir = [], []
evs = sorted((e for e in json.load(open(f'{D}/evenements.json')) if e.get('dmy') and e['dmy'][2] >= an_min and e['tag'][:4] in TYPE), key=lambda e: e['dmy'][::-1])
for e in evs:
    typ, (j, m, a) = TYPE[e['tag'][:4]], e['dmy']
    d0 = date(a, m, j)
    trouves = []
    for ecart in (0, -1, 1, -2, 2, -3, 3):
        for c in chercher(typ, DateField1=f'{d0 + timedelta(ecart):%d/%m/%Y}'):
            r, p, haut = comparer(e, c[3])
            if r >= .72 and p or r >= .9 or haut >= .9 and p:
                trouves.append((ecart, r, p, c))
        if ecart == 0 and any(x[1] >= .8 and x[2] for x in trouves):
            break
    bons = {x[3][0]: x for x in trouves if x[0] == 0 and x[1] >= .8 and x[2]}
    qui = f"{e['mari']['prenom']} {e['mari']['nom']} × {e['femme']['prenom']} {e['femme']['nom']}" if e['kind'] == 'fam' else f"{e['qui']['prenom']} {e['qui']['nom']}"
    if len([x for x in trouves if x[0] == 0 and x[1] >= .8 and x[2]]) == 1:
        x = next(iter(bons.values()))
        surs.append({'n': e['n'], 'src': lien(x[3]), 'lu': f"index Rivierenland, {e['dmy'][0]}/{m}/{a} : {x[3][3]} ({x[3][2]})", 'origine': 'index Rivierenland', 'douteux': False})
        continue
    if not trouves:
        for an in (a, a - 1, a + 1):
            f = dict(StringField3=e['mari']['nom'], StringField8=e['femme']['nom']) if e['kind'] == 'fam' else dict(StringField3=e['qui']['nom'])
            for c in chercher(typ, DateField1=str(an), **f):
                r, p, _ = comparer(e, c[3])
                if r >= .8 and p:
                    trouves.append((f'année {an}', r, p, c))
    revoir.append(f"#{e['n']} {e['tag']} {e['date']} {qui} (p. {(e.get('pere') or {}).get('nom')}, conj. {[c['prenom'] + ' ' + c['nom'] for c in e.get('conjoints') or [] if c]})\n"
                  + ''.join(f'   {x[0]} | {x[1]} {x[2]} | {x[3][3]} | {x[3][2]} | {x[3][0]}\n' for x in sorted(trouves, key=lambda x: (-x[1], -x[2]))[:8]))
open(f'{D}/resultats_index_riv.jsonl', 'w').write(''.join(json.dumps(x, ensure_ascii=False) + '\n' for x in surs))
open(f'{D}/rivierenland_revoir.txt', 'w').write('\n'.join(revoir))
print(len(evs), 'événements,', len(surs), 'sûrs,', len(revoir), 'à revoir')
