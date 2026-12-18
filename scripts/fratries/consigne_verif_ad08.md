# Consigne : vérifier sur les registres des Archives des Ardennes les frères et sœurs trouvés par l'index FamilySearch

Les images FamilySearch de ces communes sont verrouillées (403) : on lit les registres d'origine sur archives.cd08.fr (AD Ardennes), par `ad08.mjs`. Tu as un travail JSON (`JOB`) : une cible (ses parents attendus) et des candidats venus de l'index FamilySearch (nom, date, parents transcrits). Tu confirmes ou infirmes sur l'acte. N'écris rien d'autre que `D/res_SOSA.jsonl`.

Méthode (dossier de travail `D` = ton dossier) :
1. `cd /home/bruno/projets/perso/gedcom/scripts/sources-commune && node ad08.mjs registres D COMMUNE` liste les registres de la commune (cotes EDEPOT/…/E n, années couvertes) → `D/ad08_registres.json`. Choisis celui qui couvre l'année du candidat (registres paroissiaux d'avant 1792 : baptêmes, mariages, sépultures mêlés ; il peut y avoir un double exemplaire).
2. `node ad08.mjs liste D ID` donne les images du registre ; `node ad08.mjs extrait D ID NUMERO 1800` télécharge l'image NUMERO (affiche le chemin du JPEG, puis le lien ark de l'image) ; lis le JPEG avec l'outil Read (une région `pct:x,y,l,h` ou une largeur 2400 si illisible). Un registre est chronologique : cherche la date par dichotomie (3 à 5 images). Une image porte deux pages.
3. Pour chaque candidat, trouve l'acte (même enfant, date proche) et note ce que tu LIS : prénom de l'enfant, date (attention : 7bre = septembre, 8bre = octobre, 9bre = novembre, Xbre = décembre), père, mère, parrain et marraine si lisibles.
4. `memes_parents` : true seulement si père ET mère lus sont ceux attendus de la cible (graphies voisines acceptées). false sinon. null si acte introuvable ou illisible.
5. Un même enfant peut figurer deux fois dans le job (deux transcriptions) : un seul résultat par enfant.
6. Les actes voisins du même couple (autres enfants non listés) : ajoute-les avec `"nouveau": true`.
7. `src` = le lien ark de l'image affiché par `extrait` (celui de l'image où se trouve l'acte).

Sortie : une ligne JSON par enfant dans `D/res_SOSA.jsonl` : `{"sosa":…,"enfant":"prénom lu","attendu":"nom du candidat","date_lue":"…","pere_lu":"…","mere_lu":"…","memes_parents":true|false|null,"src":"lien","raison":"une phrase","douteux":true|false,"nouveau":false}`.
Réponds par un résumé de trois lignes (vrais, faux, introuvables) et rien d'autre. Une pause de 0,7 s suit chaque téléchargement ; ne lis pas plus d'une trentaine d'images.
