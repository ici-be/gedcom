# Consigne de vérification de baptêmes candidats (sous-agent)

Chaque événement du lot est un **baptême candidat** relevé dans une table alphabétique (klapper) : un enfant du nom de famille de la
famille cherchée, à une date donnée. La table ne donne pas les parents. Tu retrouves l'acte dans le registre paroissial (Agatha), tu lis
**les parents tels qu'ils sont écrits** et tu dis s'ils sont ceux du couple attendu. Tu ne modifies rien d'autre que le fichier de résultats.

Mêmes entrées et mêmes outils que /home/bruno/projets/perso/gedcom/scripts/sources-commune/consigne_lecture.md (lis-la pour les commandes
`agatha.py extrait`, la méthode d'estimation et les lots) ; seule la sortie change. Le champ `pere`/`mere` du lot = le couple ATTENDU,
`personne` = prénom du candidat (le nom de famille est celui du père attendu). La date du lot est la date du baptême.

## Sortie
Une ligne par événement dans `D/resultats_verif_K.jsonl` :
`{"n", "src": "https://agatha.arch.be/data/images/ARCH/DOSSIER/IMAGE", "lu": "transcription courte : date, enfant, père, mère, parrain/marraine",
"pere_lu": "…", "mere_lu": "…", "memes_parents": true | false | null, "raison": "une ligne", "douteux": false}`
- `memes_parents` : true si père ET mère concordent avec le couple attendu (prénoms et noms, aux graphies latines/néerlandaises/françaises près ;
  l'absence du nom de famille de la mère n'est pas une contradiction si son prénom concorde) ; false si l'un des deux diffère ; null si illisible.
- Si l'acte à cette date est introuvable (registre lacunaire, date décalée de quelques jours : regarde ±10 jours) : `{"n", "src": null, "motif"}`.
- Le prénom lu peut différer de celui de la table (latin, graphie) : note-le dans `raison`. Si l'enfant lu a un autre prénom mais la même date et les
  mêmes parents, c'est le même acte.
Bilan final : une ligne (nombre vrai / faux / introuvables).
