---
name: freres-soeurs-manquants
description: Cherche les frères et sœurs manquants des ancêtres (Sosa) d'Olivia qui n'en ont pas encore dans l'arbre, par les tables alphabétiques scannées (klappers, tables de baptêmes) de la commune du Sosa sur FamilySearch, ou à défaut par l'index nominatif de FamilySearch, et rend un tableau nom / Sosa / frères et sœurs manquants (date de naissance ou de baptême, lieu) / lien vers chaque acte ou vers la page d'index qui les liste. À utiliser quand Bruno demande les frères et sœurs manquants, les fratries à compléter, ou lance le skill avec un Sosa, un siècle ou un nombre de cibles. Par défaut seulement les Sosa, sans fratrie dans l'arbre, nés au XVIIIe siècle.
---

# Frères et sœurs manquants des Sosa

## Méthode A (à préférer) : tables alphabétiques de la commune
Beaucoup de paroisses brabançonnes ont sur FamilySearch un klapper des baptêmes (Pepingen 008453328, Sint-Pieters-Leeuw 008453313,
Vlezenbeek 008453344, Oudenaken 008453290, Scheldewindeke 008412004, Bassilly « Tables » 008416215), alors que l'index nominatif n'a presque rien.
1. `python3 -I cibles.py D …` (voir plus bas), puis `node ../sources-commune/fs_catalogue.mjs D/catalogue.json Commune…` pour les communes des cibles.
2. `python3 -I tables.py D D/catalogue.json [--sosa …]` : écrit `D/lot_tables_<sosa>.json` (cible, parents, fenêtre, films de table) et liste les cibles sans table.
3. Un sous-agent `general-purpose`, `model: "sonnet"` (lecture d'écriture manuscrite : Haiku non essayé), par cible, 5 en parallèle au plus, avec :
   « Lis d'abord la consigne /home/bruno/projets/perso/gedcom/scripts/fratries/consigne_tables.md et applique-la. LOT = D/lot_tables_N.json ; D = … ;
   lance les commandes Bash depuis /home/bruno/projets/perso/gedcom/scripts/sources-commune. » ~50 000 tokens et 2 à 3 min par cible, 6 à 20 images.
   Résultat dans `D/tables_resultats.jsonl` (une ligne par enfant du même nom dans la fenêtre, avec le lien de l'image du klapper, ou une ligne `aucun`).
4. Les klappers ne donnent en général ni père ni mère : chaque ligne est un **candidat homonyme** à confirmer sur le registre (folio ou date → registre
   paroissial de la commune, voir `sources-commune`). Dans le tableau final, le lien est celui de la page du klapper (« page index qui les liste »).
   Si la cible elle-même n'est pas dans le klapper (cas 594, 604 au test), le dire : klapper incomplet ou lieu de baptême différent.
5. Rapport et réponse comme aux étapes 7-8 plus bas.

## Méthode B : index nominatif FamilySearch par les parents (communes sans table, France, Pays-Bas…)

Principe : une seule requête par couple de parents (père + mère, sans prénom d'enfant) dans l'index FamilySearch
renvoie tous les baptêmes et naissances du couple. Tout le tri est fait par script (aucun modèle de langage) ;
les modèles économes (`haiku`) ne servent qu'à départager les cas ambigus, sur du texte seulement, jamais sur des images.
Ne rien écrire dans Geneanet : le résultat est un tableau à relire par Bruno.

Outil : `scripts/fratries/` (depuis ce dossier). `D` = dossier de travail dans le scratchpad, par ex. `<scratchpad>/fratries`.
Prérequis : le Chrome de travail connecté à FamilySearch (`node ../sources-commune/sessions.mjs`) et un export GEDCOM
récent dans `~/Téléchargements` (le plus récent `bveyckemans_*` est pris).

## Arguments (tous facultatifs)
- portée : Sosa sans fratrie dans l'arbre (défaut) ; `--tous` pour tous les Sosa (la fratrie connue sert alors à écarter les doublons) ;
- siècle : `--siecle 1700-1799` (défaut) ; `--sosa 52,53` pour des Sosa précis ; `--limite N` ;
- génération maximale `--gen-max 14`.

## Déroulé

0. **Mémoire et pCloud** : chercher une note `freres-soeurs-manquants` et les dossiers `pcloud:Généalogie/Recherches/Fratries manquantes*/` :
   les cibles déjà traitées (avec ou sans résultat) ne sont pas refaites.
1. **Sessions** : `node ../sources-commune/sessions.mjs` (FamilySearch connecté ; Geneanet inutile ici).
2. **Cibles** : `python3 -I cibles.py D [options]` → `D/cibles.json` et la liste (Sosa, naissance, commune, parents, fenêtre de recherche).
   Écarter à la main les cibles dont un parent n'a ni prénom ni nom (`??`), et celles hors du périmètre de l'index
   (Angleterre, etc., FamilySearch n'y indexe que peu). Ordre conseillé : Brabant, Flandre, Luxembourg, Limbourg, Hainaut.
3. **Recherche** : `node chercher.mjs D [sosa1,sosa2,…]` en arrière-plan : 2 requêtes par cible (avec la commune, puis sans),
   ~8 s par cible, pauses automatiques sur 429 (compter 15 à 30 cibles par quart d'heure). Reprise possible : les cibles faites sont sautées.
4. **Tri** : `python3 -I trier.py D` → `D/manquants.md` et `D/manquants.json`. Un candidat est gardé s'il a une date de
   naissance/baptême dans la fenêtre (mariage des parents → naissance de la mère + 46 ans) et des parents concordants
   (prénom et nom, graphies et traductions comprises). La cible et la fratrie déjà dans l'arbre sont écartées.
   Niveaux : `sûr` (père et mère concordent), `probable` (marqué « ? » : un parent incomplet), `à trancher` (annexe).
   Si la cible elle-même n'est pas retrouvée dans l'index (`retrouve_cible` faux), l'index ne couvre sans doute pas la paroisse :
   dire « rien à conclure » pour cette cible, ne pas conclure à l'absence de fratrie.
5. **Départage (modèle économe)** : pour les seuls candidats `probable` / `à trancher`, lancer un sous-agent
   `general-purpose` avec `model: "haiku"`, sans outil autre que Read : lui donner `D/manquants.json` (extraits des
   cibles concernées) et lui demander, pour chaque candidat, `oui` / `non` / `peut-être` avec une raison d'une ligne, en
   se fondant sur : même couple (prénoms et noms, variantes latin/néerlandais/français), écart de dates plausible
   (de 9 mois à 2 ans entre naissances, mère de 16 à 46 ans), lieu voisin de la commune de la cible. Consigne à donner : « oui » dès que le nom de famille de la mère et celui du père concordent aux graphies près et qu'un prénom
   est un des prénoms composés de l'arbre (Charle = Carolus) ; « peut-être » seulement si la mère diffère (remariage ou erreur de
   l'arbre : le dire) ; « non » sinon (Haiku, sans cette précision, a mis 0 oui sur 37 lors du test). Préparer l'entrée avec
   `python3 -I departage_entree.py D`, relire avec `python3 -I trier.py D --departage`. Sortie en JSON dans
   `D/departage.json`. Un `non` retire la ligne ; un `peut-être` reste marqué « ? ». Pas de Sonnet ni d'Opus ici.
6. **Cibles sans résultat** : le tableau donne pour elles le lien de la recherche FamilySearch par les parents
   (« page d'index »), à ouvrir à la main. Si Bruno veut aller plus loin sur l'une d'elles, passer à
   `sources-commune` (portée `fratrie`) ou à `recherche-ancetre` : lire les registres paroissiaux sur Agatha coûte
   bien plus cher (images, Sonnet) que cette passe.
7. **Rapport** : écrire `D/rapport.md` (tableau final nom / Sosa / frères et sœurs manquants avec date et lieu / lien de chaque acte
   ou de la page d'index ; puis cibles sans résultat avec le motif — paroisse non indexée, cible non retrouvée — et
   recherches négatives faites, pour ne pas les refaire). Copier `D` (sans `ged/`) sur
   `pcloud:Généalogie/Recherches/Fratries manquantes <AAAA-MM-JJ>/` avec `rclone copyto`, écrire la note de mémoire,
   commiter et pousser les scripts.
8. **Réponse à Bruno** : le tableau (ou son début s'il dépasse une vingtaine de lignes), le nombre de cibles traitées /
   avec résultat / sans, et le chemin pCloud.

## Règles
- Aucune modification de l'arbre : seulement un tableau de propositions.
- Les liens d'actes sont ceux de FamilySearch (`https://www.familysearch.org/ark:/61903/1:2:…`, fiche d'index ; l'image
  3:1 est dans `manquants.json`, champ `image`, souvent verrouillée). Un candidat sans fiche reçoit le lien de recherche par les parents.
- Espace fine insécable (U+202F) devant « : » et « ; » dans les textes français du rapport.
- Ne jamais lire ni afficher la valeur d'un champ de formulaire ; ne pas contourner un CAPTCHA.

## Repères (test du 18/12/2026)
21 cibles du XVIIIe siècle (Brabant, Hainaut, Flandre, Limbourg, Ardennes) : l'index FamilySearch ne retrouve la cible elle-même que dans 2 cas (Birgden, Vlezenbeek) ; les paroisses brabançonnes d'avant 1800 y sont rares. Un résultat vide est donc fréquent et ne prouve pas l'absence de fratrie. Une requête sans lieu rend des homonymes : le tri par les deux parents est indispensable.

## Repères (klappers, test du 18/12/2026)
5 cibles : Vlezenbeek (Mertens, 1774) 10 enfants Mertens 1764-1777 à départager par les registres ; Pepingen, Sint-Pieters-Leeuw, Oudenaken, Bassilly : aucun enfant du couple
(les Heremans, Deboyer et Mertens de la fenêtre ont d'autres parents). Les klappers sans parents donnent beaucoup d'homonymes pour les noms courants.
Séance Brabant du 18/12/2026 : 24 cibles, 19 klappers lus (50 à 80 000 tokens Sonnet chacun, 7 en parallèle au plus) ; `python3 -I tables_tableau.py D` compile le tableau. Klappers avec parents : Nethen (tables 1721-1796), Wambeek, Langdorp, Groot-Bijgaarden (klapper détaillé) ; sans parents : Sint-Pieters-Leeuw, Vlezenbeek, Oudenaken, Dilbeek, Sint-Martens-Lennik (le film contient aussi un klapper détaillé, images ~360-490). Pas de table au catalogue : Asse, Itterbeek, Ternat (le catalogue confond avec la Haute-Marne), Nivelles, Wavre, Villers-la-Ville, Kester. Une cible absente du klapper (594, 604, 1125, 1133, 1213) signale un klapper lacunaire ou un autre lieu de baptême.

## Vérifier par les registres, puis poser sur Geneanet (séance du 18/12/2026)

Les klappers sans parents (Vlezenbeek, Oudenaken, Dilbeek, Sint-Martens-Lennik, Sint-Pieters-Leeuw) donnent des homonymes à départager :
1. `python3 -I verifier.py D COMMUNE SOSA[,SOSA…]` crée `D/<COMMUNE>/` : un événement de baptême par candidat à date exacte, avec les parents de la cible comme parents attendus, puis `localiser.py` et `lots.py` de `sources-commune` donnent les lots.
2. Un sous-agent Sonnet par lot (`consigne_verif.md`, 6 à 7 en parallèle) lit l'acte Agatha et écrit `resultats_verif_K.jsonl` (`memes_parents` vrai, faux ou nul). Ne garder que `memes_parents: true` sans doute.
3. `node gn_etat.mjs D 599,913,…` lit en ligne les fratries déjà présentes (l'arbre en ligne a de l'avance sur l'export : Sosa 1001 était déjà complet).
4. Écrire `ajouts.json` (n, sosa, prenom, nom, sexe, dmy, lieu, src = lien de l'acte, oc de la cible), puis `node gn_ajouter.mjs D ajouts.json` (essai à blanc), puis `--valider [n,…]`. Statut posé : **Décédé(e)** (demande de Bruno), événement Baptême, source = lien de l'acte. Le script saute ceux déjà présents, gère le message « homonyme existant » (Nouvel Individu, Créer cet individu), relit la fiche et tient `gn_journal.jsonl`. `gn_statut.mjs` corrige le statut d'une fiche.
5. Rapport (`rapport_verif.md`) : posés, non posés avec leurs liens, écartés.
Résultat du test : 34 posés sur 7 Sosa (26 créés, 8 déjà là). Sans registre (parents donnés par le klapper) : 1084, 1242, 1243 posés avec le lien du klapper ; 1001 (déjà dans l'arbre, année seule) complété par `gn_completer.mjs` (jour, mois, source).

## Hors Brabant (séance du 18/12/2026)
Index FS par les parents (`chercher.mjs`, 104 cibles) : 13 cibles avec candidats ; les images FS de beaucoup de communes sont verrouillées (403), et archives.cd08.fr (Ardennes) refusait `ad08.mjs` (403 « Attack detected », jamais de page à débloquer à la main) : corrigé le 19/12/2026, `ad08.mjs` fait ses appels par `fetch` dans une page du site ouverte dans le Chrome 9333 (accord de Bruno) ; les Sosa 1516, 1517, 1519 sont faits (`rapport_ardennes.md`, 12 posés). Si l'index FS ne rend que du bruit (recensements américains), la session FS du Chrome 9333 est échue : demander à Bruno de se reconnecter. Klappers de communes flamandes : `fs_catalogue.mjs` avec les noms néerlandais (Gent, Antwerpen) ; `tables.py` reconnaît aussi « Alfabetische tafels op dopen ». Vérification d'une image FS : `consigne_verif_fs.md` ; Ardennes : `consigne_verif_ad08.md`. Posés : 388, 1368, 945, 1103, 1182, 1216, 1658, 578 (voir `rapport_hors_brabant.md`).
