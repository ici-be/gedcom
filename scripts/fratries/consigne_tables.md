# Consigne de lecture d'un klapper (table alphabétique de baptêmes) — sous-agent

Tu cherches, dans une table alphabétique manuscrite de baptêmes (FamilySearch), les enfants d'un couple, pour repérer des
frères et sœurs d'une personne déjà connue. Tu ne modifies rien d'autre que le fichier de résultats.

## Entrées
`LOT` (JSON) : `cible` (déjà connue, à ne pas rendre), `naissance`, `commune`, `pere`/`mere` (prénom, nom : graphies à
chercher, avec les variantes néerlandaises/latines du nom de famille), `fenetre` [début, fin] (années où des frères et sœurs
sont plausibles), `fratrie_connue`, `films` (dgs et contenu). `D` : dossier de travail.
Commandes (depuis /home/bruno/projets/perso/gedcom/scripts/sources-commune) :
- `node fs.mjs film D DGS` : nombre d'images du film (cache) ;
- `node fs.mjs extrait D DGS IMAGE LARGEUR REGION` : chemin du JPEG (à lire avec Read), puis le lien ark de l'image.
  REGION : `full` ou `pct:x,y,l,h` (ex. `pct:0,0,50,100` = page de gauche).

## Méthode
1. Un klapper est classé par lettre initiale du nom de l'enfant, souvent puis (grossièrement) par prénom ou par date ; chaque
   ligne : nom, prénom(s), parfois père/mère, date de l'acte, folio (blad). Lis d'abord UNE image (900 px, `full`) pour comprendre les
   colonnes, puis cherche la lettre du nom de famille par dichotomie (3 à 6 images à 700-900 px suffisent ; la lettre voulue
   est à peu près proportionnelle à la position dans la table, en tenant compte des sections baptêmes/mariages/sépultures
   du film : si le film contient plusieurs klappers, repère d'abord celui des baptêmes).
2. Sur les pages du nom de famille, zoome (1200-1400 px, moitié de page) et relève TOUTES les lignes dont le nom de famille
   est celui de la cible ou une variante (Herremans = Heremans = Hermans…). Les lignes d'enfants dont la date tombe dans
   la fenêtre sont les candidats ; note aussi les mariages du même nom s'ils sont dans la même table (facultatif).
3. Pour chaque candidat : prénom(s), nom tel qu'écrit, date lue, parents s'ils sont indiqués, folio. Un prénom de père
   qui contredit le père de la cible rend le candidat « douteux » (autre famille du même nom). Compare à la fratrie connue
   et à la cible (déjà dans l'arbre : ne pas la rendre comme manquante, la noter `"cible": true`).
4. Ne relis pas une image déjà vue. Maximum 20 images au total. Si la lettre est introuvable, dis-le.

## Sortie
Ajoute à `D/tables_resultats.jsonl` une ligne par candidat (et une ligne `{"sosa", "aucun": true, "motif"}` s'il n'y en a aucun) :
`{"sosa", "enfant": "Prénom Nom", "date": "AAAA-MM-JJ ou texte lu", "parents_lus": "…", "folio": "…", "film": DGS, "image": N,
"src": lien ark de l'image, "douteux": false, "cible": false}`. Réponds par un bilan d'une ligne (nombre de candidats, images lues).
