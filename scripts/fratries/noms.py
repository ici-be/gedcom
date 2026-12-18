"""Comparaison de prénoms et de noms (graphies, latin/néerlandais/français), copiée de sources-commune/apparier.py."""
from difflib import SequenceMatcher
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "sources-commune"))
from gedcom import simple  # noqa: E402

EQUIV = [{'jan', 'joannes', 'johannes', 'jean', 'johan', 'joanna', 'jeanne', 'joanne'}, {'petrus', 'pierre', 'pieter', 'peter'},
         {'maria', 'marie', 'mari'}, {'elisabeth', 'elisabetha', 'elisa', 'elizabeth', 'isabella', 'lisa'},
         {'guilielmus', 'guilelmus', 'guillaume', 'willem', 'wilhelmus', 'gulielmus'}, {'henricus', 'henri', 'hendrik', 'henrick'},
         {'jacobus', 'jacques', 'jacob', 'jacomo'}, {'catharina', 'catherine', 'catharine', 'katharina'}, {'anna', 'anne'},
         {'adrianus', 'adriaen', 'adriaan', 'adrien'}, {'franciscus', 'frans', 'francois'}, {'cornelius', 'corneille', 'cornelis'},
         {'josephus', 'joseph', 'jozef'}, {'martinus', 'martin', 'marten', 'merten'}, {'antonius', 'antoine', 'anthonis', 'antoon'},
         {'michael', 'michiel', 'michel'}, {'judocus', 'joos', 'josse'}, {'egidius', 'gilles', 'gielis'}, {'dymphna', 'dimphna', 'dympna'},
         {'theresia', 'therese'}, {'ludovicus', 'louis', 'lodewijk'}, {'andreas', 'andre'}, {'renerius', 'rener', 'reinier'}]


def prenom_ok(a, b):
    a, b = simple(a), simple(b)
    if not a or not b:
        return None
    x, y = a[0], b[0]
    if x == y or SequenceMatcher(None, x, y).ratio() >= 0.75 or any(x in s and y in s for s in EQUIV):
        return True
    return any(t in b for t in a[:2]) or any(t in a for t in b[:2])


def nom_ok(a, b):
    a, b = ''.join(simple(a)), ''.join(simple(b))
    if not a or not b:
        return None
    for p in ('vander', 'vande', 'van', 'de'):
        a, b = a.removeprefix(p) if len(a) > len(p) + 3 else a, b.removeprefix(p) if len(b) > len(p) + 3 else b
    return a == b or SequenceMatcher(None, a, b).ratio() >= 0.78


def pers_ok(arbre, fs_nom):
    if not arbre or not fs_nom:
        return None
    t = fs_nom.split()
    if len(t) < 2:
        return prenom_ok(arbre['prenom'], fs_nom)
    # le nom de famille FS peut compter plusieurs mots : on essaie les découpages
    for k in range(1, len(t)):
        if prenom_ok(arbre['prenom'], ' '.join(t[:k])) and nom_ok(arbre['nom'], ' '.join(t[k:])):
            return True
    return False
