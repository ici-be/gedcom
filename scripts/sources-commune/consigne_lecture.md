# Consigne de lecture d'un lot d'actes (sous-agent)

Tu retrouves, dans les images d'Agatha (Archives de l'État en Belgique), l'acte de chaque événement d'un lot,
et tu notes le lien de l'image. Tu ne modifies rien d'autre que le fichier de résultats.

## Entrées
- `LOT` : fichier JSON du lot. Pour chaque événement : `n`, `evenement` (BIRT naissance, BAPM baptême,
  DEAT décès, BURI sépulture, MARR mariage), `date` (date de l'arbre), la personne et ses proches
  (parents, conjoints ; pour un mariage, les époux et leurs parents), et `registres` : registre(s) probable(s),
  avec `dossier` (dossier IIIF), `images` (images probables, dans l'ordre) et `estimation` (image la plus probable).
- `D` : dossier de travail. Outil (depuis `/home/bruno/projets/perso/gedcom/scripts/sources-commune`) :
  `python3 -I agatha.py extrait D DOSSIER IMAGE LARGEUR REGION` télécharge un extrait et affiche le chemin du
  JPEG, que tu lis avec Read. REGION : `full`, ou `pct:x,y,l,h` en pourcentages (ex. `pct:0,0,50,100` = moitié
  gauche, `pct:50,0,50,100` = moitié droite, `pct:0,0,100,50` = moitié haute).

**Registre FamilySearch** (le registre a un champ `dgs`) : `node fs.mjs extrait D DGS IMAGE LARGEUR REGION`
(IMAGE = numéro dans le film, 1 = première) affiche le chemin du JPEG puis le lien ark de l'image : c'est ce
lien (`https://www.familysearch.org/ark:/61903/3:1:…`) qui va dans `src`. Les images voisines sont les numéros
voisins. Un film contient souvent plusieurs registres à la suite (baptêmes, puis mariages, puis décès ; en état
civil, naissances, mariages et décès année par année, avec tables) : si l'image lue n'est pas du bon type, cherche
la bonne section en sautant de 10 en 10. Le champ `index_fs` de l'événement, s'il existe, donne ce que l'index
nominatif de FamilySearch a relevé (date exacte, parents) : c'est une aide pour reconnaître l'acte, pas une preuve.
**Candidats de l'index FamilySearch** : chaque ligne de `index_fs` finit par le lien ark d'une image
(`→ 3:1:…`). Commence par elle : `node fs.mjs ark D 3:1:… LARGEUR REGION` affiche le film et le numéro de
l'image, le chemin du JPEG puis le lien ark (images voisines : `node fs.mjs extrait D DGS NUMÉRO …`). Si l'acte
y est (même personne et au moins un parent ou le conjoint), `src` = ce lien ark ; sinon passe aux registres
Agatha. Pour un mariage, ce doit être l'acte de mariage lui-même, pas une publication de bans ni la mention
d'un divorce. Un événement peut n'avoir que des candidats FamilySearch (`registres` vide).
Le champ `indications`, s'il existe, donne la fiche d'une base d'index locale (paroisse, date exacte, graphie du
nom, registre ou page) : la date qui y figure est souvent plus juste que celle de l'arbre ; sers-t'en pour
reconnaître la paroisse sur l'image et viser le bon jour, et signale l'écart de date dans `ecart`.
Si aucun film proposé ne couvre l'année, essaie les films de numéro voisin (DGS ± 1, ± 2 : les films d'état civil
d'une commune se suivent) : `node fs.mjs film D DGS` dit s'il existe, puis lis sa première image pour voir les années.

**Registre des Archives du Cher** (champ `dgs` de la forme `ad18-ID`) : `node ad18.mjs extrait D ID IMAGE LARGEUR REGION`
(ID = nombre après `ad18-`, IMAGE = numéro dans le registre, 1 = première) affiche le chemin du JPEG puis le lien ark de
l'image (`https://www.archives18.fr/ark:41383/…`) : c'est ce lien qui va dans `src`. Les registres d'avant 1793 mêlent
baptêmes, mariages et sépultures dans l'ordre des dates ; les registres d'état civil vont souvent par année et par type.
La liste des registres de la commune (cote, années) est dans `D/ad18_registres.json` ; `node ad18.mjs liste D ID` charge
un registre voisin s'il le faut.

**Registre des Archives du Nord** (champ `dgs` de la forme `adn-ARK`) : `python3 -I adn.py extrait D ARK IMAGE LARGEUR REGION`
(ARK = texte après `adn-`, IMAGE = rang dans le registre, 1 = première) affiche le chemin du JPEG puis le lien à citer
(`https://archivesdepartementales.lenord.fr/ark:/33518/ARK/UUID`) : il va dans `src`. La liste des images est déjà chargée
(`D/adn/ARK/liste.json`) ; `python3 -I adn.py liste D ARK` charge un registre voisin, `python3 -I adn.py registres D COMMUNE`
la liste des registres de la commune. Registres de B, M, S ou BMS (mêlés) dans l'ordre des dates, parfois « en désordre » ou
« lacunes ». Les images sont souvent des doubles pages. Même méthode que pour Agatha : image estimée, lecture à 900 px en
`full`, dichotomie par les dates, puis zoom (`pct:`) ; au plus ~15 images par événement.

**Registre des Archives de la Meuse ou de la Nièvre** (champ `dgs` de la forme `meuse-ARK` ou `nievre-ARK`) : `node mnesys.mjs SITE extrait D ARK IMAGE LARGEUR REGION`
(SITE = `meuse` ou `nievre`, ARK = texte après le tiret, IMAGE = rang dans le registre, 1 = première) affiche le chemin du JPEG puis le lien à citer
(`https://archives.meuse.fr/ark:/52669/ARK/UUID`) : il va dans `src`. La liste des images est déjà chargée (`D/mn/ARK/liste.json`) ;
`node mnesys.mjs SITE liste D ARK` charge un registre voisin, `node mnesys.mjs SITE registres D COMMUNE` la liste des registres. Registres d'avant 1793 mêlant
baptêmes, mariages et sépultures dans l'ordre des dates ; certains registres (copies) se chevauchent. Estimation d'image peu fiable : dichotomie sur les dates.

**Registre des Archives des Ardennes** (champ `dgs` de la forme `ad08-ID`) : `node ad08.mjs extrait D ID IMAGE LARGEUR REGION`
(mêmes réglages qu'`ad18.mjs`) affiche le chemin du JPEG puis le lien de l'image (`https://archives.cd08.fr/ark:75583/…`) : c'est ce lien
qui va dans `src`. Registres de la commune : `D/ad08_registres.json` ; les registres paroissiaux (EDEPOT/…/E n) mêlent baptêmes,
mariages et sépultures dans l'ordre des dates.

**Registre des Archives de la Haute-Marne** (champ `dgs` de la forme `ad52-ID`, ex. `ad52-1E0490_001`) : `node ad52.mjs extrait D ID IMAGE LARGEUR REGION`
(IMAGE = numéro dans le registre, 1 = première ; une image = une page ou une double page) affiche le chemin du JPEG puis le lien permanent
de l'image (`https://recherche.archives.haute-marne.fr/viewer/series/E/1E/…/?img=….jpg`) : c'est ce lien qui va dans `src`. Les registres
d'avant 1792 mêlent baptêmes, mariages et sépultures dans l'ordre des dates. Liste des registres : `D/ad52_registres.json`.

## Méthode
- Économise les images : commence à l'image estimée, à 900 px de large en `full`, juste pour lire les dates
  et repérer où se trouve l'acte ; puis zoome sur la page ou la colonne utile (`pct:…`, 1200-1400 px) pour lire
  l'acte. Ne relis pas une image déjà vue. Si les dates lues sont avant la date cherchée, avance ; sinon recule.
  Les images voisines de l'estimation (en dehors de `images`) sont dans le même registre ; leur nom suit la même
  numérotation (`0_2308`, `0_2309`… ; certaines ont un suffixe `_r`, `_v`, `_B` : prends les noms tels que
  listés quand c'est possible, sinon essaie le numéro suivant).
- Les registres paroissiaux sont en latin (baptizatus/a, parentes, susceptores/patrini ; matrimonio iuncti ;
  sepultus/obiit) ; les actes civils en français (an IV-1814) puis en néerlandais. Les prénoms varient
  (Joannes/Jan/Jean, Petrus/Pierre, Elisabeth/Elisa…) et les noms aussi (Boogaerts/Bogaers) : c'est normal.
- Un baptême se fait souvent le jour de la naissance ou le lendemain : si l'arbre donne une naissance et que le
  registre est un registre de baptêmes, l'acte de baptême convient (note l'écart de date s'il y en a un).
- Retiens un acte seulement si l'enfant (ou le défunt, ou les époux) **et** au moins un parent (ou le conjoint)
  concordent. Un écart de date ou de prénom est possible : note-le dans `ecart`. Si tu hésites vraiment,
  `"douteux": true` et explique pourquoi. Ne devine jamais un lien.
- Sous la Révolution, les registres civils d'Agatha sont étiquetés en années grégoriennes approximatives
  (un registre « 1799-1800 » peut être celui de l'an VIII ou de l'an IX) : si le registre proposé ne couvre pas la
  date, cherche le registre voisin du même type dans `D/agatha_CS.json` (`python3 -I agatha.py images D BOOKPART`),
  et pour 1796-1800 pense aussi au registre paroissial de baptêmes.
- **Grandes villes** (Bruxelles, Anvers…) : une année d'état civil peut être répartie en plusieurs volumes, chacun
  une tranche de numéros d'actes (indiquée entre parenthèses dans `quoi` quand Agatha la donne). Les volumes
  proposés sont classés du plus probable au moins probable ; ceux sans tranche viennent en dernier (ordre inconnu,
  ou double exemplaire). Repère-toi aux numéros des actes et aux dates lues : si le volume ne couvre pas la date,
  passe au suivant. Les autres volumes de l'année sont dans `D/agatha_CS.json` (`python3 -I agatha.py images D BOOKPART`).
- Au plus ~12 images par événement. Au-delà, abandonne-le avec un motif précis (images lues, dates couvertes).
- Plusieurs événements du lot peuvent se trouver sur la même image : lis-la une fois pour tous.

## Sortie
Ajoute une ligne JSON par événement (y compris les non trouvés) à `D/resultats_lot_K.jsonl`, au fur et à mesure (écris-la avec `json.dumps`, jamais à la main : une barre oblique inverse égarée rend la ligne illisible) :
- trouvé : `{"n": 12, "src": "https://agatha.arch.be/data/images/511/DOSSIER/IMAGE", "lu": "Baptême 5/7/1701 : Joannes, fils de Martinus Boogaerts et d'Elisabetha Stakenborgh ; parrain …", "ecart": "…" (facultatif), "douteux": false}`
  (`511` = premier nombre du nom du dossier, ex. `511_0001_126_00007_000` → `511`) ;
  Pour un événement `BIRT` (naissance), ajoute toujours trois champs qui disent ce que l'acte établit :
  `"acte": "baptême"` ou `"naissance"` (acte civil de naissance), `"date_acte": "JJ/MM/AAAA"` (date du baptême ou
  de l'acte) et `"naissance_dans_acte"` : la date de naissance écrite dans l'acte (`"JJ/MM/AAAA"`, aussi quand
  c'est le jour même : « natus hodie », « né ce jour ») ou `null` si l'acte ne dit rien de la naissance. Ne mets
  `null` que si tu as lu l'acte en entier et qu'il ne parle pas de la naissance. Si tu hésites, mets la date que
  tu crois lire et signale-le dans `ecart`. Ces champs permettent de changer la naissance de l'arbre en baptême
  quand l'arbre a pris la date du baptême pour une date de naissance.
- non trouvé : `{"n": 12, "src": null, "motif": "images 0_2301 à 0_2312 lues (juin-août 1701), pas de Joannes Boogaerts"}`.

Ta réponse finale tient en une ligne : « lot K : X trouvés, Y douteux, Z non trouvés ». Pas de transcription
dans la réponse (elles sont dans le fichier).
