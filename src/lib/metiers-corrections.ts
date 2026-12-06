// Libellés de métier qui ne sont pas des métiers tels quels : titres suivis d'un lieu,
// lieux en trop, fautes de frappe, mots néerlandais ou anglais, phrases tirées d'actes…
// Chaque cas reçoit une proposition de correction. Rien n'est modifié dans le fichier.

/** Forme de comparaison : minuscules, sans accents, œ → oe, espaces simples */
export function formeCle(s: string): string {
  return s.toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim()
}

export type CategorieCorrection =
  | 'Hors métiers'
  | 'Titre avec complément'
  | 'Titre manquant'
  | 'Lieu en trop'
  | 'Plusieurs métiers'
  | 'Faute de frappe'
  | 'Autre langue'
  | 'Pas un métier'
  | 'Précision entre parenthèses'
  | 'Trait d’union'
  | 'À vérifier'

export interface Correction {
  categorie: CategorieCorrection
  /** Ce qu'il faudrait écrire à la place ; « — » quand rien ne convient */
  proposition: string
  /** Explication courte */
  note: string
}

interface Titre {
  /** Forme de comparaison */
  cle: string
  /** Forme affichée dans la proposition */
  label: string
  /** Noblesse et dignités : pas un métier ; fonction communale ou judiciaire : un office */
  genre: 'noblesse' | 'dignite' | 'fonction'
}

// Titres reconnus en tête de libellé. Les plus longs d'abord (voir titreDe).
const TITRES: Titre[] = [
  ...['roi', 'reine', 'empereur', 'impératrice', 'duc', 'duchesse', 'comte', 'comtesse', 'prince', 'baron', 'vicomte', 'chevalier',
    'seigneur', 'sire', 'dame', 'dame héritière', 'châtelain', 'châtelaine', 'co-duc', 'souverain', 'sieur', 'croisé', 'pape', 'consul']
    .map((t) => ({ label: t === 'dame héritière' ? 'Dame' : t.charAt(0).toUpperCase() + t.slice(1), cle: formeCle(t), genre: 'noblesse' as const })),
  ...['archevêque', 'évêque', 'abbesse', 'chanoinesse'].map((t) => ({ label: t.charAt(0).toUpperCase() + t.slice(1), cle: formeCle(t), genre: 'dignite' as const })),
  ...[['avoué', 'Avoué'], ['voué', 'Voué'], ['bailli', 'Bailli'], ['grand-bailly', 'Bailli'], ['lieutenant-bailli', 'Lieutenant-bailli'],
    ['lieutenant-balli', 'Lieutenant-bailli'], ['mayeur', 'Mayeur'], ['maire du palais', 'Maire du palais'], ['maire', 'Maire'],
    ['bourgmestre', 'Bourgmestre'], ['échevin', 'Échevin'], ['prévôt', 'Prévôt'], ['panetier', 'Panetier'], ['mambour', 'Mambour'],
    ['procureur d\'office', 'Procureur d’office'], ['homme de fief', 'Homme de fief'], ['sergent', 'Sergent'], ['sergeant', 'Sergent']]
    .map(([t, label]) => ({ label, cle: formeCle(t), genre: 'fonction' as const })),
].sort((a, b) => b.cle.length - a.cle.length)

/** Le titre en tête du libellé, avec ce qui le suit (le lieu, la terre…) */
export function titreDe(libelle: string): { titre: Titre; reste: string } | undefined {
  const f = formeCle(libelle)
  for (const t of TITRES) {
    if (f === t.cle) return { titre: t, reste: '' }
    if (f.startsWith(t.cle + ' ')) return { titre: t, reste: f.slice(t.cle.length + 1) }
  }
  return undefined
}

/** Vrai pour « Seigneur de Diest », faux pour « Roi » ou « Mayeur » */
export function titreAvecComplement(libelle: string): boolean {
  return !!titreDe(libelle)?.reste
}

// Libellés tels quels, par forme de comparaison : ce qu'il faut en faire
const MANUEL: [string | RegExp, Correction][] = [
  // fautes de frappe
  ['maon', { categorie: 'Faute de frappe', proposition: 'Maçon', note: 'Faute de frappe pour « maçon ».' }],
  ['journhaliere', { categorie: 'Faute de frappe', proposition: 'Journalière', note: 'Faute de frappe.' }],
  ['ouvriere de fabnique', { categorie: 'Faute de frappe', proposition: 'Ouvrière de fabrique', note: 'Faute de frappe.' }],
  ['ouvriere casqietiere', { categorie: 'Faute de frappe', proposition: 'Ouvrière casquetière', note: 'Faute de frappe.' }],
  ['marhand de charbon', { categorie: 'Faute de frappe', proposition: 'Marchand de charbon', note: 'Faute de frappe.' }],
  ['caberetier', { categorie: 'Faute de frappe', proposition: 'Cabaretier', note: 'Faute de frappe.' }],
  ['chef d\'orchestrre', { categorie: 'Faute de frappe', proposition: 'Chef d’orchestre', note: 'Faute de frappe.' }],
  ['employe au chemin der fer', { categorie: 'Faute de frappe', proposition: 'Employé au chemin de fer', note: 'Faute de frappe (« der » pour « de »).' }],
  ['marchand fabricien', { categorie: 'Faute de frappe', proposition: 'Marchand fabricant', note: 'Faute de frappe ou forme dialectale.' }],
  ['tailleur de linnes', { categorie: 'À vérifier', proposition: 'Tailleur de limes ?', note: 'Probablement « limes » (outil) ; à vérifier sur l’acte.' }],
  ['seigenur de jodion', { categorie: 'Titre avec complément', proposition: 'Seigneur', note: 'Faute de frappe ; le nom de la seigneurie n’est pas un métier.' }],
  // néerlandais et anglais
  ['metser', { categorie: 'Autre langue', proposition: 'Maçon', note: 'Néerlandais : metser = maçon.' }],
  ['wagenmaker', { categorie: 'Autre langue', proposition: 'Charron', note: 'Néerlandais : wagenmaker = charron.' }],
  ['orgelbouwer', { categorie: 'Autre langue', proposition: 'Facteur d’orgues', note: 'Néerlandais : orgelbouwer = facteur d’orgues.' }],
  ['werkman', { categorie: 'Autre langue', proposition: 'Ouvrier', note: 'Néerlandais : werkman = ouvrier.' }],
  ['aerbeyder', { categorie: 'Autre langue', proposition: 'Ouvrier', note: 'Néerlandais ancien : arbeider = ouvrier.' }],
  ['aerbeydster', { categorie: 'Autre langue', proposition: 'Ouvrière', note: 'Néerlandais ancien : arbeidster = ouvrière.' }],
  ['daglooner', { categorie: 'Autre langue', proposition: 'Journalier', note: 'Néerlandais : dagloon = journalier.' }],
  ['dagloonster', { categorie: 'Autre langue', proposition: 'Journalière', note: 'Néerlandais : dagloonster = journalière.' }],
  ['dagloner / koopman', { categorie: 'Plusieurs métiers', proposition: 'Journalier, marchand', note: 'Néerlandais : deux métiers séparés par « / ».' }],
  ['dienstmeyt', { categorie: 'Autre langue', proposition: 'Servante', note: 'Néerlandais : dienstmeid = servante.' }],
  ['landbouwster', { categorie: 'Autre langue', proposition: 'Cultivatrice', note: 'Néerlandais : landbouwster = cultivatrice.' }],
  ['ondrwijzeres', { categorie: 'Autre langue', proposition: 'Institutrice', note: 'Néerlandais : onderwijzeres = institutrice.' }],
  ['spinster', { categorie: 'À vérifier', proposition: 'Fileuse ?', note: 'Anglais : « spinster » vaut « fileuse » dans les anciens textes, mais aussi « célibataire ».' }],
  ['public artist', { categorie: 'Autre langue', proposition: 'Artiste', note: 'Anglais : public artist = artiste.' }],
  [/^werkvrous handwerkster dienstmeid/, { categorie: 'Autre langue', proposition: 'Servante', note: 'Néerlandais : dienstmeid = servante ; le lieu et « handwerkster » (ouvrière) sont à retirer.' }],
  [/^handwerkster herbergierster/, { categorie: 'Autre langue', proposition: 'Cabaretière', note: 'Néerlandais : herbergierster = aubergiste ; « handwerkster » (ouvrière) est trop vague.' }],
  ['brouwer-herbergier', { categorie: 'Plusieurs métiers', proposition: 'Brasseur, cabaretier', note: 'Néerlandais : deux métiers.' }],
  [/^schepen /, { categorie: 'Titre avec complément', proposition: 'Échevin', note: 'Néerlandais : schepen = échevin.' }],
  [/^wethouder van /, { categorie: 'Titre avec complément', proposition: 'Échevin', note: 'Néerlandais : wethouder = échevin ; la date est à retirer.' }],
  [/^buitenpoorter van /, { categorie: 'Titre avec complément', proposition: 'Bourgeois', note: 'Néerlandais : buitenpoorter = bourgeois ; la date est à retirer.' }],
  [/^heer van /, { categorie: 'Titre avec complément', proposition: 'Seigneur', note: 'Néerlandais : heer = seigneur ; le nom du bien est à retirer.' }],
  [/^kasteelvrouw /, { categorie: 'Titre avec complément', proposition: 'Châtelaine', note: 'Néerlandais : kasteelvrouw = châtelaine.' }],
  [/^pachter /, { categorie: 'Autre langue', proposition: 'Fermier', note: 'Néerlandais : pachter = fermier ; le nom de la ferme est à retirer.' }],
  // pas des métiers
  ['henri', { categorie: 'Pas un métier', proposition: '—', note: 'Un prénom : le champ n’a pas été rempli avec un métier.' }],
  ['francois', { categorie: 'Pas un métier', proposition: '—', note: 'Un prénom : le champ n’a pas été rempli avec un métier.' }],
  ['titre monsieur', { categorie: 'Pas un métier', proposition: '—', note: 'Titre de civilité.' }],
  ['sans profession', { categorie: 'Pas un métier', proposition: '—', note: 'Absence de métier : le champ peut être retiré.' }],
  ['retired', { categorie: 'Pas un métier', proposition: 'Retraité', note: 'Anglais : un statut, pas un métier.' }],
  ['mere au foyer', { categorie: 'Pas un métier', proposition: 'Ménagère', note: 'Formulation de recensement : « ménagère » ou « sans profession ».' }],
  ['salarie', { categorie: 'Pas un métier', proposition: '—', note: 'Un statut : préciser le métier.' }],
  ['employeur', { categorie: 'Pas un métier', proposition: '—', note: 'Un statut : préciser le métier.' }],
  ['par profession du 6 fevrier 1453', { categorie: 'Pas un métier', proposition: '—', note: 'Phrase tirée d’un acte, pas un métier.' }],
  ['sainte ode de savoie', { categorie: 'Pas un métier', proposition: '—', note: 'Une personne, pas un métier.' }],
  ['congreganiste de la sainte vierge', { categorie: 'Pas un métier', proposition: 'Congréganiste', note: 'Appartenance à une confrérie, pas un métier.' }],
  ['sieur de veaux', { categorie: 'À vérifier', proposition: 'Marchand de veaux ?', note: '« Sieur » est un titre : le métier est probablement « marchand de veaux ».' }],
  ['communication radio sabena', { categorie: 'À vérifier', proposition: 'Radiotélégraphiste ?', note: 'Fonction dans la compagnie Sabena : à préciser.' }],
  ['merbes et jeumont', { categorie: 'Titre manquant', proposition: '—', note: 'Lieux seuls : le titre (seigneur, comte…) a disparu.' }],
  ['chef viking', { categorie: 'Hors métiers', proposition: 'Hors métiers', note: 'Titre historique, pas un métier.' }],
  // lieux et titres mal découpés
  ['notaire royal a renaix', { categorie: 'Lieu en trop', proposition: 'Notaire', note: 'Le lieu n’est pas un métier.' }],
  ['receveur de la ville de renaix', { categorie: 'Lieu en trop', proposition: 'Receveur', note: 'Le lieu n’est pas un métier.' }],
  ['concierge a la citadelle de dinant', { categorie: 'Lieu en trop', proposition: 'Concierge', note: 'Le lieu n’est pas un métier.' }],
  ['religieux a l\'abbaye de gembloux', { categorie: 'Lieu en trop', proposition: 'Religieux', note: 'Le lieu n’est pas un métier.' }],
  [/^brasseur a /, { categorie: 'Lieu en trop', proposition: 'Brasseur', note: 'Le nom de l’enseigne et le lieu ne sont pas des métiers.' }],
  // plusieurs métiers dans un même libellé
  ['tisserand et maçon', { categorie: 'Plusieurs métiers', proposition: 'Tisserand, maçon', note: 'Deux métiers : les séparer par une virgule.' }],
  ['dessinateur et scenariste de bandes dessinees', { categorie: 'Plusieurs métiers', proposition: 'Dessinateur, scénariste', note: 'Deux métiers : les séparer par une virgule.' }],
  ['violoniste compositeur', { categorie: 'Plusieurs métiers', proposition: 'Violoniste, compositeur', note: 'Deux métiers : les séparer par une virgule.' }],
  ['meunier-papetier', { categorie: 'Plusieurs métiers', proposition: 'Meunier, papetier', note: 'Deux métiers : les séparer par une virgule.' }],
  ['marchand et negociant en toiles et autres textiles', { categorie: 'Plusieurs métiers', proposition: 'Négociant en toiles', note: 'Marchand et négociant désignent le même métier.' }],
  [/^mayeur de strud - maitre des forges/, { categorie: 'Plusieurs métiers', proposition: 'Maître des forges', note: 'Fonctions et métier séparés par des tirets : ne garder que le métier, ou séparer par des virgules.' }],
  [/^mayeur de strud - echevin/, { categorie: 'Plusieurs métiers', proposition: 'Mayeur', note: 'Deux fonctions séparées par un tiret : ce ne sont pas des métiers.' }],
]

function majuscule(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/** Libellé découpé et corrigé, ou rien si le libellé est correct */
export function corriger(libelle: string): Correction | undefined {
  const f = formeCle(libelle)

  // 1. Cas connus
  for (const [cle, c] of MANUEL) {
    const ok = typeof cle === 'string' ? f === formeCle(cle) : cle.test(f)
    if (ok) return c
  }

  // 2. Titre suivi d'un lieu, ou titre seul
  const t = titreDe(libelle)
  if (t) {
    if (!t.reste) {
      if (t.titre.genre === 'noblesse') return { categorie: 'Hors métiers', proposition: 'Hors métiers', note: `« ${t.titre.label} » est un titre, pas un métier : à retirer des métiers ou à classer dans un champ « titre ».` }
      return undefined // un office seul (bailli, maire…) peut rester tel quel
    }
    const note = t.titre.genre === 'noblesse'
      ? 'Le titre seul est gardé ; le lieu ou la terre qui suit n’est pas un métier.'
      : t.titre.genre === 'dignite' ? 'La dignité seule est gardée ; le diocèse ou le lieu ne sont pas des métiers.' : 'La fonction seule est gardée ; le lieu n’est pas un métier.'
    return { categorie: 'Titre avec complément', proposition: t.titre.label, note }
  }

  // 3. Titre manquant : le libellé commence par un lieu ou un nom
  if (/^(de|d['’]|du) /.test(f)) return { categorie: 'Titre manquant', proposition: '—', note: 'Le libellé commence par un lieu : le titre (seigneur, comte…) a disparu.' }

  // 4. Précision entre parenthèses
  const parenthese = libelle.match(/^(.+?)\s*\(([^)]*)\)$/)
  if (parenthese) return { categorie: 'Précision entre parenthèses', proposition: parenthese[1].trim(), note: `La précision « ${parenthese[2]} » n’est pas un métier.` }

  // 5. Lieu après « à », « au », « de la ville de », « de » suivi d'une majuscule
  const lieu = libelle.match(/^(.+?)\s+(?:à|au|aux|en|de la ville de|de la|de)\s+([A-ZÀ-Ý].*)$/)
  if (lieu && !/^(chemins?|ponts|ministere|conservatoire|compagnie|legion|regiment|timbre|sabena|ulb|etat|long cours|guides|cour|usine|station|bureau|octroi|regie|caisse|tramways?|armees|hopital|royal|cie|poste|hotel)\b/i.test(formeCle(lieu[2]))) {
    const avant = lieu[1].trim()
    if (/ et /.test(avant)) return { categorie: 'Plusieurs métiers', proposition: majuscule(avant.replace(/ et /, ', ')), note: 'Deux métiers : les séparer par une virgule ; le lieu n’est pas un métier.' }
    return { categorie: 'Lieu en trop', proposition: majuscule(avant), note: `Le lieu « ${lieu[2]} » n’est pas un métier.` }
  }

  // 6. Trait d'union entre « ouvrier » et son complément
  const trait = libelle.match(/^(ouvri(?:er|ère))-(.+)$/i)
  if (trait) {
    return { categorie: 'Trait d’union', proposition: majuscule(`${trait[1]} ${trait[2]}`), note: 'Un trait d’union inutile entre « ouvrier » et son complément.' }
  }

  return undefined
}
