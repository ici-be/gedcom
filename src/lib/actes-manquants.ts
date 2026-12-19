// Les actes à chercher, un par fait (naissance, mariage, décès), et pour chacun les actes déjà sourcés qui en sont proches :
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
  /** Commune de l'acte, si l'arbre la donne */
  commune?: string
}

/** Pourquoi cet acte est proche : même commune et même type, même commune, ou famille */
export type Palier = 1 | 2 | 3

export interface Voisin {
  /** Identifiant de l'image (identifiantImage) */
  id: string
  url: string
  /** familysearch, agatha ou autre */
  site: string
  type: TypeActe
  annee?: number
  commune?: string
  /** Nom de la commune tel qu'écrit dans l'arbre */
  lieu?: string
  /** Écart d'années avec l'acte cherché (négatif : plus ancien) */
  ecart?: number
  palier: Palier
  /** L'acte concerne la famille proche (parent, conjoint, enfant, frère ou sœur) */
  famille: boolean
  /** « Jean Dupont » ou « Jean Dupont × Marie Lambert » */
  qui: string
}

const TYPES_EVENEMENT: Record<string, TypeActe> = { BIRT: 'naissance', BAPM: 'naissance', CHR: 'naissance', DEAT: 'deces', BURI: 'deces', CREM: 'deces', MARR: 'mariage', MARB: 'mariage', MARC: 'mariage', MARL: 'mariage' }

/** Écart maximal d'années pour deux actes de la même commune */
export const ECART_MAX = 10
const MAX_VOISINS = 5

export function normaliserCommune(lieu: string): string {
  return decouperLieu(lieu).nom.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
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
  voisin: Omit<Voisin, 'ecart' | 'palier' | 'famille'>
  personnes: string[]
}

export interface IndexVoisins {
  /** Les voisins de l'acte, du plus proche au plus lointain (5 au plus) */
  voisins: (a: ActeManquant) => Voisin[]
}

/** Les actes sourcés par une image de registre, rangés par commune et par personne */
export function indexerVoisins(arbre: Arbre): IndexVoisins {
  const parCommune = new Map<string, EvenementSource[]>()
  const parPersonne = new Map<string, EvenementSource[]>()
  const ajouter = (e: Evenement, personnes: string[], qui: string) => {
    const type = TYPES_EVENEMENT[e.tag]
    if (!type) return
    const vus = new Set<string>()
    for (const lien of e.sources.flatMap(liensDuTexte)) {
      const id = identifiantImage(lien)
      if (!id || vus.has(id)) continue
      vus.add(id)
      const commune = e.lieu ? normaliserCommune(e.lieu) : undefined
      const x: EvenementSource = { voisin: { id, url: lien, site: siteDuLien(lien), type, annee: annee(e.date), commune, lieu: e.lieu ? decouperLieu(e.lieu).nom : undefined, qui }, personnes }
      if (commune) { const l = parCommune.get(commune); if (l) l.push(x); else parCommune.set(commune, [x]) }
      for (const p of personnes) { const l = parPersonne.get(p); if (l) l.push(x); else parPersonne.set(p, [x]) }
    }
  }
  for (const ind of arbre.individus.values()) for (const e of ind.evenements) ajouter(e, [ind.id], nom(ind))
  for (const fam of arbre.familles.values()) {
    const conjoints = [fam.mari, fam.femme].filter((x): x is string => !!x)
    const qui = conjoints.map((c) => nom(arbre.individus.get(c))).join(' × ')
    for (const e of fam.evenements) ajouter(e, conjoints, qui)
  }

  /** La personne, ses parents, ses conjoints, ses enfants, ses frères et sœurs */
  const proches = (id: string): Set<string> => {
    const r = new Set([id])
    const ind = arbre.individus.get(id)
    if (!ind) return r
    for (const f of ind.famc) {
      const fam = arbre.familles.get(f)
      if (!fam) continue
      for (const x of [fam.mari, fam.femme, ...fam.enfants]) if (x) r.add(x)
    }
    for (const f of ind.fams) {
      const fam = arbre.familles.get(f)
      if (!fam) continue
      for (const x of [fam.mari, fam.femme, ...fam.enfants]) if (x) r.add(x)
    }
    return r
  }

  return {
    voisins(a) {
      const meilleurs = new Map<string, Voisin>()
      const famille = new Set(a.personnes.flatMap((p) => [...proches(p)]))
      const proposer = (x: EvenementSource, palier: Palier) => {
        const ecart = a.annee !== undefined && x.voisin.annee !== undefined ? x.voisin.annee - a.annee : undefined
        const v: Voisin = { ...x.voisin, ecart, palier, famille: x.personnes.some((p) => famille.has(p)) }
        const avant = meilleurs.get(v.id)
        if (!avant || comparer(v, avant) < 0) meilleurs.set(v.id, v)
      }
      const comparer = (x: Voisin, y: Voisin) =>
        x.palier - y.palier || Math.abs(x.ecart ?? 999) - Math.abs(y.ecart ?? 999) || (x.annee ?? 0) - (y.annee ?? 0)

      if (a.commune && a.annee !== undefined) {
        for (const x of parCommune.get(a.commune) ?? []) {
          if (x.voisin.annee === undefined || Math.abs(x.voisin.annee - a.annee) > ECART_MAX) continue
          proposer(x, x.voisin.type === a.type ? 1 : 2)
        }
      }
      for (const p of famille) for (const x of parPersonne.get(p) ?? []) proposer(x, 3)
      // un acte déjà sourcé du même fait ne compte pas (il serait déjà là) : on écarte l'acte lui-même
      return [...meilleurs.values()]
        .filter((v) => !(v.type === a.type && a.personnes.every((p) => parPersonne.get(p)?.some((x) => x.voisin.id === v.id))))
        .sort(comparer)
        .slice(0, MAX_VOISINS)
    },
  }
}
