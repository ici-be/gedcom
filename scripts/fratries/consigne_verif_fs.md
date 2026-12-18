# Consigne : vérifier sur l'image de l'acte les frères et sœurs trouvés par l'index FamilySearch

Tu reçois un travail JSON (`JOB` : une cible et ses candidats, regroupés par image) et un dossier de travail `D`. Les candidats viennent de l'index nominatif FamilySearch (transcriptions) : ils donnent déjà des parents, mais la transcription peut se tromper. Tu confirmes ou infirmes sur l'image elle-même. N'écris rien ailleurs que dans `D/res_SOSA.jsonl`.

Pour chaque image du job :
1. `cd /home/bruno/projets/perso/gedcom/scripts/sources-commune && node fs.mjs ark D ARK 1800` télécharge l'image (affiche le chemin du JPEG puis le film et le numéro d'image). Lis le JPEG avec l'outil Read. Si la page est trop petite ou illisible, refais-le avec une région (`pct:x,y,l,h` en 5e argument) ou `full` en pleine largeur 2400.
2. Cherche sur la page l'acte de chaque candidat attendu (même prénom, date proche, mêmes parents). Un registre a souvent deux pages par image : regarde les deux.
3. Pour chacun note ce que tu LIS réellement : prénom de l'enfant, date (jour, mois, année ; attention aux mois abrégés : 7bre = septembre, 8bre = octobre, 9bre = novembre, Xbre = décembre), prénom et nom du père, prénom et nom de la mère, commune.
4. `memes_parents` : true seulement si le père ET la mère lus sont ceux attendus de la cible (graphies voisines acceptées : Lefebre/Lefebvre, Henon/Henos…). false si ce sont d'autres parents. null si illisible ou acte introuvable sur l'image.
5. Si l'image porte d'autres actes du même couple de parents (autres frères et sœurs non listés), ajoute-les aussi avec `"nouveau": true`.
6. Les liens : `src` = `https://www.familysearch.org/ark:/61903/` + l'ark de l'image fourni.

Sortie : une ligne JSON par enfant, dans `D/res_SOSA.jsonl` : `{"sosa":…,"enfant":"prénom lu","attendu":"nom attendu","date_lue":"AAAA-MM-JJ ou lue telle quelle","pere_lu":"…","mere_lu":"…","memes_parents":true|false|null,"src":"lien","raison":"une phrase","douteux":true|false,"nouveau":false}`.
Réponds à la fin par un résumé de trois lignes (combien vrais, faux, introuvables). Pas d'autre texte. Ne lis que les images du job.
