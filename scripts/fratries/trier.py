"""Trie les résultats de chercher.mjs : garde les baptêmes/naissances dont les parents sont ceux de la cible,
écarte la cible et la fratrie déjà dans l'arbre, et écrit le tableau des frères et sœurs manquants.

  python3 -I trier.py DOSSIER [--min-sur]

Sortie : DOSSIER/manquants.json et DOSSIER/manquants.md (une ligne par cible : nom / Sosa / frères et sœurs
manquants avec date et lieu / lien de chaque acte, ou lien de la recherche par les parents). Aucun modèle de langage.
Niveaux : « sûr » = père et mère concordent (prénom et nom), date dans la fenêtre ; « probable » = nom du père et prénom
de la mère concordent, ou lieu différent de la commune de la cible ; « à trancher » = un seul parent concorde clairement.
« à trancher » n'apparaît qu'en annexe (--min-sur les écarte).
"""
import json
import os
import re
import sys
import urllib.parse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from noms import nom_ok, prenom_ok  # noqa: E402

dossier = sys.argv[1]
cibles = {c['sosa']: c for c in json.load(open(f'{dossier}/cibles.json'))}
brut = {}
for l in open(f'{dossier}/fs_fratrie.jsonl'):
    d = json.loads(l)
    brut[d['sosa']] = d

NAT = {'Birth', 'Baptism', 'Christening', 'BirthRegistration'}


def propre(s):
    return None if (not s or '??' in s) else s


def decoupe(nom_fs, ref):
    """(prénom ok, nom ok) du nom FS contre {'prenom','nom'} de l'arbre ; None si l'arbre n'a pas l'info."""
    t = (nom_fs or '').split()
    pre, nom = propre(ref['prenom']), propre(ref['nom'])
    if len(t) < 2:
        return (prenom_ok(pre, nom_fs) if pre else None), None
    meilleur = (False, False)
    for k in range(1, len(t)):
        a = prenom_ok(pre, ' '.join(t[:k])) if pre else None
        b = nom_ok(nom, ' '.join(t[k:])) if nom else None
        if (bool(a) + bool(b)) > (bool(meilleur[0]) + bool(meilleur[1])):
            meilleur = (a, b)
    return meilleur


def parent(c, roles, ref):
    for r, n in c['proches']:
        if r in roles:
            p, nm = decoupe(n, ref)
            if p or nm:
                return p, nm, n
    return None, None, None


def date_naiss(c):
    """(date AAAA-MM-JJ ou None, année, lieu, texte) du premier fait de naissance/baptême."""
    for t, orig, ds, lieu in c['faits']:
        if t in NAT:
            y = re.search(r'(\d{4})', orig)
            return (ds[0] if ds else None), (int(y[1]) if y else None), lieu, orig
    return None, None, '', ''


def lien_recherche(cb):
    q = {}
    for k, p, pre in (('father', cb['pere'], 'fatherGivenName'), ('mother', cb['mere'], 'motherGivenName')):
        if propre(p['prenom']):
            q[f'q.{pre}'] = p['prenom']
        if propre(p['nom']):
            q[f'q.{k}Surname'] = p['nom']
    q['q.birthLikeDate.from'], q['q.birthLikeDate.to'] = cb['fenetre']
    return 'https://www.familysearch.org/search/record/results?' + urllib.parse.urlencode(q)


sorties = []
for sosa, cb in cibles.items():
    if sosa not in brut or not propre(cb['pere']['nom']):
        continue  # père sans nom : la recherche par la seule mère ne donne que des homonymes
    vus, trouves = set(), []
    for rq in brut[sosa]['requetes']:
        for c in rq['cands']:
            d, y, lieu, orig = date_naiss(c)
            if not y or not (cb['fenetre'][0] - 1 <= y <= cb['fenetre'][1] + 1):
                continue
            pp, pn, _ = parent(c, {'Father'}, cb['pere'])
            mp, mn, _ = parent(c, {'Mother'}, cb['mere'])
            if not (pp or pn or mp or mn):  # registres « Principal » : parents sous un autre rôle
                noms = [n for r, n in c['proches'] if r == 'Principal']
                pp, pn = next(((a, b) for a, b in (decoupe(n, cb['pere']) for n in noms) if a and b), (None, None))
                mp, mn = next(((a, b) for a, b in (decoupe(n, cb['mere']) for n in noms) if a and b), (None, None))
            if not (pn or mn):
                continue
            pere_full, mere_full = bool(pp and pn), bool(mp and mn)
            mere_sans_nom = bool(mp) and mn is None  # la mère n'a pas de nom de famille dans l'acte
            if pere_full and mere_full:
                niveau = 'sûr'
            elif (pere_full and mere_sans_nom) or (pn and mn):
                niveau = 'probable'  # un parent complet et l'autre incomplet, ou les deux noms de famille concordent
            elif pn:
                niveau = 'à trancher'  # seul le nom du père concorde
            else:
                continue  # seul un nom de mère concorde : trop de homonymes
            # sans les deux parents au complet, le lieu doit être celui de la cible (sinon : homonymes)
            if niveau != 'sûr' and lieu and not nom_ok(cb['commune'], lieu.split(',')[0]):
                continue
            prenom = c['nom'].split()[0] if c['nom'] else ''
            cle = (d or str(y), re.sub(r'[^a-z]', '', prenom.lower())[:5])
            if cle in vus:
                continue
            vus.add(cle)
            trouves.append({'nom': c['nom'], 'date': d, 'annee': y, 'date_texte': orig, 'lieu': lieu, 'niveau': niveau,
                            'collection': c['coll'], 'fiche': c['fiche'], 'image': c['img'],
                            'parents': [n for r, n in c['proches'] if r in ('Father', 'Mother', 'Principal')][:2]})
    # écarte la cible elle-même et la fratrie connue
    cy = cb['naissance']['annee']
    restants = []
    for t in trouves:
        pre = (t['nom'] or '').split()[0]
        if abs(t['annee'] - cy) <= 1 and prenom_ok(cb['qui']['prenom'], pre):
            t['ecarte'] = 'cible'
            continue
        if any(f['annee'] and abs(t['annee'] - f['annee']) <= 1 and prenom_ok(f['prenom'], pre) for f in cb['fratrie_connue']):
            t['ecarte'] = 'fratrie connue'
            continue
        restants.append(t)
    restants.sort(key=lambda t: (t['date'] or str(t['annee'])))
    sorties.append({'sosa': sosa, 'nom': f"{cb['qui']['prenom']} {cb['qui']['nom']}", 'naissance': cb['naissance']['annee'],
                    'commune': cb['commune'], 'pere': f"{cb['pere']['prenom']} {cb['pere']['nom']}",
                    'mere': f"{cb['mere']['prenom']} {cb['mere']['nom']}", 'fenetre': cb['fenetre'],
                    'retrouve_cible': any(t.get('ecarte') == 'cible' for t in trouves),
                    'manquants': restants, 'lien_recherche': lien_recherche(cb)})

json.dump(sorties, open(f'{dossier}/manquants.json', 'w'), ensure_ascii=False, indent=1)
min_sur = '--min-sur' in sys.argv
if '--departage' in sys.argv and os.path.exists(f'{dossier}/departage.json'):
    verdicts = {(v['sosa'], v['n']): v for v in json.load(open(f'{dossier}/departage.json'))}
    for s in sorties:
        for i, t in enumerate(t for t in s['manquants'] if t['niveau'] != 'sûr'):
            v = verdicts.get((s['sosa'], i))
            if v:
                t['departage'], t['raison'] = v['verdict'], v['raison']
                t['niveau'] = {'oui': 'probable', 'non': 'écarté'}.get(v['verdict'], 'à trancher')
        s['manquants'] = [t for t in s['manquants'] if t['niveau'] != 'écarté']
    json.dump(sorties, open(f'{dossier}/manquants.json', 'w'), ensure_ascii=False, indent=1)
L = ['| Nom | Sosa | Frères et sœurs manquants | Acte / index |', '|---|---|---|---|']
annexe = []
nb = 0
for s in sorties:
    bons = [t for t in s['manquants'] if t['niveau'] != 'à trancher']
    doute = [t for t in s['manquants'] if t['niveau'] == 'à trancher']
    if bons:
        def f(t):
            u = f"https://www.familysearch.org/ark:/61903/{t['fiche']}" if t['fiche'] else s['lien_recherche']
            return t
        noms = '<br>'.join(f"{t['nom']} — {t['date_texte'] or t['annee']}{' (' + t['lieu'].split(',')[0] + ')' if t['lieu'] else ''}{' ?' if t['niveau'] == 'probable' and t.get('departage') != 'oui' else ''}" for t in bons)
        liens = '<br>'.join(f"[acte](https://www.familysearch.org/ark:/61903/{t['fiche']})" if t['fiche'] else f"[index]({s['lien_recherche']})" for t in bons)
        L.append(f"| {s['nom']} ({s['naissance']}, {s['commune']}) | {s['sosa']} | {noms} | {liens} |")
        nb += len(bons)
    if doute and not min_sur:
        annexe.append((s, doute))
if annexe:
    L += ['', '## À trancher (un seul parent concorde)', '']
    for s, d in annexe:
        for t in d:
            L.append(f"- Sosa {s['sosa']} {s['nom']} : {t['nom']} — {t['date_texte'] or t['annee']} {t['lieu']} — parents {t['parents']}{' — ' + t['raison'] if t.get('raison') else ''} — [fiche](https://www.familysearch.org/ark:/61903/{t['fiche']})")
open(f'{dossier}/manquants.md', 'w').write('\n'.join(L) + '\n')
print(f'{nb} frères et sœurs manquants pour {sum(1 for s in sorties if any(t["niveau"] != "à trancher" for t in s["manquants"]))} cibles sur {len(sorties)} ; cible retrouvée dans l’index : {sum(1 for s in sorties if s["retrouve_cible"])}')
print('\n'.join(L))
