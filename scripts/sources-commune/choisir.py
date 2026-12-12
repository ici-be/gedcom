"""Commune à traiter quand aucune n'est donnée : celle qui a le plus d'événements datés sans lien chez les
ancêtres de REF et leurs frères et sœurs (unions des ancêtres comprises), et la portée à prendre.

  python3 -I choisir.py [--ref @I21@] [--ged EXPORT] [--seuil 100] [--top 10] [--sans-pcloud]

Portée : « tous » si la commune compte moins de SEUIL événements datés sans lien pour l'arbre entier,
« fratrie » sinon. Seuls les événements à date complète comptent (les autres ne sont pas cherchés).
Une commune dont le dossier pcloud:Généalogie/Recherches/Actes de <Commune> a été modifié après l'export est
écartée (l'export ne montre pas encore les liens posés à cette séance) ; --sans-pcloud saute cette vérification.
Affiche le classement, puis une dernière ligne « CHOIX <tab> commune <tab> portée <tab> nb fratrie <tab> nb tous ».
"""
import json
import os
import re
import subprocess
import sys
import tempfile
import zipfile
from collections import Counter, defaultdict
from datetime import datetime, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gedcom import Arbre, date_dmy  # noqa: E402


def option(nom, defaut):
    return sys.argv[sys.argv.index(nom) + 1] if nom in sys.argv else defaut


ref = option('--ref', '@I21@')
seuil = int(option('--seuil', '100'))
top = int(option('--top', '10'))
ged = option('--ged', None)
if not ged:
    tel = os.path.expanduser('~/Téléchargements')
    exports = [os.path.join(tel, f) for f in os.listdir(tel) if re.match(r'bveyckemans_.*\.(zip|ged)$', f)]
    ged = max(exports, key=os.path.getmtime)
date_export = datetime.fromtimestamp(os.path.getmtime(ged), timezone.utc)
if ged.endswith('.zip'):
    with zipfile.ZipFile(ged) as z:
        nom = next(n for n in z.namelist() if n.lower().endswith('.ged'))
        dest = tempfile.mkdtemp(prefix='choisir_')
        z.extract(nom, dest)
        ged = os.path.join(dest, nom)
print('export :', ged, '| du', date_export.astimezone().strftime('%d/%m/%Y %H:%M'), '| référence :', ref)

A = Arbre(ged)
anc = A.ancetres(ref)
fratrie = {c for i in anc for f in A.v(i, 'FAMC')[:1] for c in A.v(f, 'CHIL') if c not in anc}
unions = {f for i in anc for f in A.v(i, 'FAMS')}

proche, tous = Counter(), Counter()
graphies = defaultdict(Counter)
for rid, rec in A.r.items():
    if rec['tag'] not in ('INDI', 'FAM'):
        continue
    dans = rid in anc or rid in fratrie or rid in unions
    for b in A.blocs(rid):
        plac = [x for _, t, x in b if t == 'PLAC']
        if not plac or not plac[0].split(',')[0].strip():
            continue
        texte = ''.join(x for _, t, x in b)
        if re.search(r'https?://', texte):
            continue
        date = ([x for _, t, x in b if t == 'DATE'] or [''])[0]
        if not date_dmy(date):
            continue
        lieu = plac[0].split(',')[0].strip()
        cle = lieu.lower()
        graphies[cle][lieu] += 1
        tous[cle] += 1
        if dans:
            proche[cle] += 1

# communes déjà traitées depuis l'export : dossier pCloud plus récent que l'export
recent = {}
if '--sans-pcloud' not in sys.argv:
    try:
        sortie = subprocess.run(['rclone', 'lsjson', '--dirs-only', 'pcloud:Généalogie/Recherches/'],
                                capture_output=True, text=True, timeout=120, check=True).stdout
        for d in json.loads(sortie):
            m = re.match(r'Actes d(?:e |’|\')(.+)$', d['Name'])
            if m:
                quand = datetime.fromisoformat(d['ModTime'].replace('Z', '+00:00'))
                if quand > date_export:
                    recent[m[1].strip().lower()] = quand
    except Exception as err:  # pas de réseau, rclone absent : on classe sans écarter
        print('pCloud non consulté :', repr(err)[:150])

classement = [c for c, _ in proche.most_common() if c not in recent]
for c in sorted(recent):
    if proche[c]:
        print(f'écartée (dossier pCloud du {recent[c].astimezone():%d/%m/%Y %H:%M}, après l’export) :',
              graphies[c].most_common(1)[0][0], proche[c])
print(f'{"commune":30} ancêtres+fratrie  tous')
for c in classement[:top]:
    print(f'{graphies[c].most_common(1)[0][0]:30} {proche[c]:16d}  {tous[c]:4d}')
if not classement:
    sys.exit('aucune commune à traiter')
c = classement[0]
portee = 'tous' if tous[c] < seuil else 'fratrie'
print(f'CHOIX\t{graphies[c].most_common(1)[0][0]}\t{portee}\t{proche[c]}\t{tous[c]}')
