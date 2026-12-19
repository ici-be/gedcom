// Les actes à chercher, un par fait (naissance, mariage, décès), et pour chacun les actes du même type déjà sourcés dans la même commune, à quelques années près :
// un registre ouvert à la bonne page, d'où feuilleter jusqu'à l'acte manquant.

import type { Arbre, Evenement, Individu } from './gedcom/arbre'
import { annee } from './gedcom/dates'
import { decouperLieu } from './communes'
import { identifiantImage, liensDuTexte, siteDuLien } from './actes-en-ligne'
import { anneeNaissanceEstimee, type Etat, type Suivi } from './suivi'

export type TypeActe = 'naissance' | 'mariage' | 'deces'

export const NOMS_TYPES: Record<TypeActe, string> = { naissance: 'Naissance', mariage: 'Mariage', deces: 'Décès' }

export interface ActeManquant {
  /** « N:@I1@ », « D:@I1@ » ou « M:@F1@ » */
  cle: string
  type: TypeActe
  etat: Etat
  /** Une personne, ou les deux conjoints d'un mariage */
  personnes: string[]
  famille?: string
  evenement?: Evenement
  annee?: number
  /** Année estimée (pas de date dans l'arbre) */
  estimee: boolean
  /** Date ouverte (« après 1720 », « avant 1750 ») : trop vague pour proposer un acte proche */
  imprecise: boolean
  /** Commune de l'acte, si l'arbre la donne */
  commune?: string
}

export interface Voisin {
  /** Identifiant de l'image (identifiantImage) */
  id: string
  url: string
  /** familysearch, agatha ou autre */
  site: string
  /** Nom du site pour l'affichage : FamilySearch, Agatha, ou l'adresse du site (archivesdepartementales.lenord.fr…) */
  nomSite: string
  type: TypeActe
  annee?: number
  commune?: string
  /** Nom de la commune tel qu'écrit dans l'arbre */
  lieu?: string
  /** Écart d'années avec l'acte cherché (négatif : plus ancien) */
  ecart?: number
  /** « Jean Dupont » ou « Jean Dupont × Marie Lambert » */
  qui: string
}

const TYPES_EVENEMENT: Record<string, TypeActe> = { BIRT: 'naissance', BAPM: 'naissance', CHR: 'naissance', DEAT: 'deces', BURI: 'deces', CREM: 'deces', MARR: 'mariage', MARB: 'mariage', MARC: 'mariage', MARL: 'mariage' }

/** Écart maximal d'années entre l'acte cherché et un acte voisin */
export const ECART_MAX = 5
const MAX_VOISINS = 5

export function normaliserCommune(lieu: string): string {
  // « Obrechies (Nord) » et « Obrechies » sont la même commune
  return decouperLieu(lieu).nom.replace(/\s*\(.*?\)\s*/g, ' ').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
}

/** Pages d'arbres ou d'encyclopédie : ce ne sont pas des actes */
const HOTES_IGNORES = /(^|\.)(geneanet\.org|wikipedia\.org|wikidata\.org|wikimedia\.org)$/

function hoteDuLien(lien: string): string | undefined {
  try { return new URL(lien).hostname.replace(/^www\./, '') } catch { return undefined }
}

function nomDuSite(site: string, hote: string): string {
  return site === 'familysearch' ? 'FamilySearch' : site === 'agatha' ? 'Agatha' : hote
}

const nom = (ind?: Individu) => (ind ? `${ind.prenom.split(/\s+/)[0] ?? ''} ${ind.nom}`.trim() || '?' : '?')

/** Les actes à chercher d'une personne : naissance, décès, et ses mariages (une ligne par couple, voir `cle`) */
export function actesDe(arbre: Arbre, ind: Individu, s: Suivi): ActeManquant[] {
  const r: ActeManquant[] = []
  const ajouter = (type: TypeActe, cle: string, etat: Etat, personnes: string[], evenement: Evenement | undefined, estimee: () => number | undefined, famille?: string) => {
    if (etat === 'sans-objet') return
    const an = annee(evenement?.date)
    r.push({
      cle, type, etat, personnes, famille, evenement,
      annee: an ?? estimee(), estimee: an === undefined,
      imprecise: evenement?.date?.qualif === 'après' || evenement?.date?.qualif === 'avant',
      commune: evenement?.lieu ? normaliserCommune(evenement.lieu) : undefined,
    })
  }
  const naissance = () => anneeNaissanceEstimee(arbre, ind, s.naissance)
  ajouter('naissance', 'N:' + ind.id, s.naissance.etat, [ind.id], s.naissance.evenement, naissance)
  ajouter('deces', 'D:' + ind.id, s.deces.etat, [ind.id], s.deces.evenement, () => { const n = naissance(); return n === undefined ? undefined : n + 55 })
  for (const m of s.mariages) {
    ajouter('mariage', 'M:' + (m.famille ?? ''), m.etat, [ind.id, m.conjoint].filter((x): x is string => !!x), m.evenement, () => { const n = naissance(); return n === undefined ? undefined : n + 25 }, m.famille)
  }
  return r
}

interface EvenementSource {
  voisin: Omit<Voisin, 'ecart'>
  personnes: string[]
}

export interface IndexVoisins {
  /** Les autres actes sourcés du même type dans la même commune, à moins de ECART_MAX ans, du plus proche au plus lointain */
  voisins: (a: ActeManquant) => Voisin[]
}

/** Les actes sourcés par une image de registre, rangés par commune et par personne */
export function indexerVoisins(arbre: Arbre): IndexVoisins {
  const parCommune = new Map<string, EvenementSource[]>()
  const ajouter = (e: Evenement, personnes: string[], qui: string) => {
    const type = TYPES_EVENEMENT[e.tag]
    if (!type) return
    const vus = new Set<string>()
    for (const lien of e.sources.flatMap(liensDuTexte)) {
      const hote = hoteDuLien(lien)
      if (!hote || HOTES_IGNORES.test(hote)) continue
      // une image de registre FamilySearch ou Agatha, ou n'importe quel autre lien d'archives (AD Nord, AD Ardennes…)
      const id = identifiantImage(lien) ?? 'lien:' + lien
      if (vus.has(id)) continue
      vus.add(id)
      const commune = e.lieu ? normaliserCommune(e.lieu) : undefined
      const x: EvenementSource = { voisin: { id, url: lien, site: siteDuLien(lien), nomSite: nomDuSite(siteDuLien(lien), hote), type, annee: annee(e.date), commune, lieu: e.lieu ? decouperLieu(e.lieu).nom : undefined, qui }, personnes }
      if (commune) { const l = parCommune.get(commune); if (l) l.push(x); else parCommune.set(commune, [x]) }
    }
  }
  for (const ind of arbre.individus.values()) for (const e of ind.evenements) ajouter(e, [ind.id], nom(ind))
  for (const fam of arbre.familles.values()) {
    const conjoints = [fam.mari, fam.femme].filter((x): x is string => !!x)
    const qui = conjoints.map((c) => nom(arbre.individus.get(c))).join(' × ')
    for (const e of fam.evenements) ajouter(e, conjoints, qui)
  }

  return {
    voisins(a) {
      if (!a.commune || a.annee === undefined || a.imprecise) return []
      const meilleurs = new Map<string, Voisin>()
      for (const x of parCommune.get(a.commune) ?? []) {
        // le même type d'acte, dans la même commune, à moins de ECART_MAX ans
        if (x.voisin.type !== a.type || x.voisin.annee === undefined || Math.abs(x.voisin.annee - a.annee) > ECART_MAX) continue
        // l'acte lui-même (une image déjà citée pour ces personnes) n'est pas un voisin
        if (a.personnes.every((p) => x.personnes.includes(p))) continue
        const v: Voisin = { ...x.voisin, ecart: x.voisin.annee - a.annee }
        const avant = meilleurs.get(v.id)
        if (!avant || Math.abs(v.ecart!) < Math.abs(avant.ecart!)) meilleurs.set(v.id, v)
      }
      return [...meilleurs.values()].sort((x, y) => Math.abs(x.ecart!) - Math.abs(y.ecart!) || x.annee! - y.annee!).slice(0, MAX_VOISINS)
    },
  }
}
