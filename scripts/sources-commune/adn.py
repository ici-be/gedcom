"""Archives départementales du Nord (archivesdepartementales.lenord.fr), sans navigateur.

  python3 -I adn.py registres D COMMUNE      registres de la commune (titre, ark, images) → D/adn_registres.json
  python3 -I adn.py liste D ARK              images du registre → D/adn/ARK/liste.json et D/fs_film_adn-ARK.json (format des films FS)
  python3 -I adn.py extrait D ARK IMAGE LARGEUR REGION
        télécharge l'image IMAGE (1 = première), REGION full ou pct:x,y,l,h → affiche le chemin du JPEG puis le lien à citer.

Lien à citer : https://archivesdepartementales.lenord.fr/ark:/33518/ARK/UUID (celui de l'image). COMMUNE en majuscules sans accent
(REXPOEDE). Le site répond aux requêtes simples ; une pause de 0,7 s suit chaque téléchargement.
"""
import json, os, re, sys, time, unicodedata, urllib.parse, urllib.request, html

SITE = 'https://archivesdepartementales.lenord.fr'
FORM = 'dc4e871d-0b62-41fb-9921-5ded573781b8'
UA = {'User-Agent': 'Mozilla/5.0'}


def get(u):
    return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=90).read()


def registres(D, commune):
    c = unicodedata.normalize('NFD', commune).encode('ascii', 'ignore').decode().upper()
    out, vus = [], set()
    for page in range(1, 12):
        q = urllib.parse.urlencode({'formUuid': FORM, 'mode': 'table', '0-controlledAccessGeographicName[0]': c,
                                    'sort': 'date_asc', 'resultsPerPage': 80, 'page': page})
        t = get(f'{SITE}/search/results?{q}').decode('utf8', 'replace')
        lignes = []
        for bloc in t.split('class="result record"')[1:]:
            m = re.search(r'href="https://archivesdepartementales\.lenord\.fr/ark:/33518/([a-z0-9]+)"\s+title="Voir la notice complète : ([^"]+)"', bloc)
            k = re.search(r'(\d+) medias', bloc)
            if m:
                lignes.append((m[1], m[2], int(k[1]) if k else None))
        nouveaux = [(a, html.unescape(ti), k) for a, ti, k in lignes if a not in vus]
        if not nouveaux:
            break
        for a, ti, k in nouveaux:
            vus.add(a)
            out.append({'ark': a, 'titre': ti, 'images': k})
        if f'page {page} sur' in t and re.search(rf'page {page} sur {page}\b', t):
            break
    json.dump(out, open(f'{D}/adn_registres.json', 'w'), ensure_ascii=False, indent=1)
    for r in out:
        print(r['ark'], r['titre'], r['images'])
    print(len(out), 'registres')


def liste(D, ark):
    """Le service répond par un message texte (ou 400) si la borne dépasse le dernier média : on réduit la fenêtre."""
    n, imgs = 0, []
    while True:
        j = None
        for pas in (100, 50, 20, 10, 5, 2, 1):
            try:
                r = json.loads(get(f'{SITE}/visualizer/api?arkName={ark}&start={n}&end={n + pas - 1}&group=0'))
            except urllib.error.HTTPError:
                continue
            if isinstance(r, dict):
                r = [r[k] for k in sorted(r, key=int)]
            if isinstance(r, list) and r:
                j = r
                break
        if not j:
            break
        imgs += j
        n += len(j)
    os.makedirs(f'{D}/adn/{ark}', exist_ok=True)
    json.dump(imgs, open(f'{D}/adn/{ark}/liste.json', 'w'))
    titre = imgs[0]['record']['title'][0] if imgs else ''
    json.dump({'dgs': f'adn-{ark}', 'titre': titre, 'arks': [x['url'] for x in imgs], 'iiif': [x['location']['original'] for x in imgs]},
              open(f'{D}/fs_film_adn-{ark}.json', 'w'), ensure_ascii=False)
    print(f'adn-{ark}', len(imgs), 'images', titre)


def extrait(D, ark, i, larg, region):
    from PIL import Image
    l = json.load(open(f'{D}/adn/{ark}/liste.json'))
    x = l[i - 1]
    os.makedirs(f'{D}/adn/{ark}/img', exist_ok=True)
    src = f'{D}/adn/{ark}/img/{i:03d}.jpg'
    if not os.path.exists(src):
        open(src, 'wb').write(get(x['location']['original']))
        time.sleep(0.7)
    im = Image.open(src)
    if region.startswith('pct:'):
        a, b, c, d = map(float, region[4:].split(','))
        W, H = im.size
        im = im.crop((int(W * a / 100), int(H * b / 100), int(W * (a + c) / 100), int(H * (b + d) / 100)))
    if im.width > larg:
        im = im.resize((larg, int(im.height * larg / im.width)))
    out = f'{D}/adn/{ark}/img/{i:03d}_{larg}_{region.replace(":", "").replace(",", "-")}.jpg'
    im.convert('RGB').save(out, quality=85)
    print(out)
    print(x['url'], f'({i}/{len(l)})')


if __name__ == '__main__':
    cmd, D, *r = sys.argv[1:]
    if cmd == 'registres': registres(D, r[0])
    elif cmd == 'liste': liste(D, r[0])
    elif cmd == 'extrait': extrait(D, r[0], int(r[1]), int(r[2]), r[3])
