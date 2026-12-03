// Branches isolées : les morceaux de l'arbre qui ne tiennent pas à la personne de départ, ni par un parent, ni par un conjoint, ni par
// un enfant. Pour chacun, ce qui pourrait le rattacher au bloc principal, de la piste la plus sûre à la plus vague :
// - doublon : une personne du morceau est déjà dans le bloc principal (même nom à l'orthographe près, prénoms et dates compatibles) ;
// - enfant : une racine du morceau (sans parents) pourrait être l'enfant d'un couple du bloc principal, du même nom, qui a eu des
//   enfants dans la même commune à la même époque ;
// - pont : un témoin, un parrain ou une marraine fait le lien entre le morceau et le bloc principal ;
// - patronyme : le nom du morceau est porté dans le bloc principal, dans la même commune ou ailleurs.
// Les personnes seules, sans date ni lieu, sont mises à part : rien ne permet de les rattacher.

import type { Arbre, Individu } from './gedcom/arbre'
import { annee } from './gedcom/dates'
import { decouper } from './geo'
import { cleGeneWeb, parents } from './parente'
import { clePrenom } from './prenoms'
import { comparer, fiche, prenomsCompatibles, type Fiche } from './doublons'
import { decrire, liensDeLArbre } from './graphe'

export type Categorie = 'doublon' | 'enfant' | 'pont' | 'patronyme' | 'sans-piste' | 'annexe'

export const CATEGORIES: Record<Categorie, string> = {
  doublon: 'Doublon d’une personne du bloc principal',
  enfant: 'Enfant possible d’un couple du bloc principal',
  pont: 'Lien par un témoin, un parrain ou une marraine',
  patronyme: 'Même nom que dans le bloc principal',
  'sans-piste': 'Sans piste',
  annexe: 'Personne seule, sans date ni lieu',
}

export const ORDRE_CATEGORIES: Categorie[] = ['doublon', 'enfant', 'pont', 'patronyme', 'sans-piste', 'annexe']

export interface Proposition {
  categorie: Categorie
  /** La personne du morceau */
  a: string
  /** La personne du bloc principal (doublon, pont, patronyme) */
  b?: string
  /** Le couple du bloc principal dont `a` serait l'enfant */
  famille?: string
  indices: string[]
  score: number
}

export interface Bloc {
  /** Identifiant stable d'un export à l'autre tant que le morceau ne change pas : la plus petite clé de ses membres */
  id: string
  membres: string[]
  /** Les personnes sans parents dans l'arbre, de la plus ancienne à la plus récente */
  racines: string[]
  noms: [string, number][]
  communes: [string, number][]
  debut?: number
  fin?: number
  /** Membres qui ont au moins une source */
  sources: number
  categorie: Categorie
  propositions: Proposition[]
}

export interface Branches {
  /** Le bloc de la personne de départ */
  principal: Set<string>
  blocs: Bloc[]
}

// ——— Noms ———

/**
 * Squelette d'un patronyme, pour rapprocher les graphies flamandes et françaises d'un même nom : première lettre puis consonnes,
 * y = ij = i, w = v, c = ck = q = k, ph = f, th = t, dt = t, lettres doublées réduites, s final ôté.
 * Veyckemans, Veeckmans, Weyckmans, Wyckmans et Vekeman donnent tous « vkmn ».
 */
export function squelette(nom: string): string {
  let s = cleGeneWeb(nom).replace(/\s+/g, '')
  if (!s) return ''
  s = s.replace(/ij/g, 'i').replace(/y/g, 'i').replace(/w/g, 'v').replace(/ph/g, 'f').replace(/th/g, 't').replace(/dt/g, 't')
    .replace(/ck|c|q/g, 'k').replace(/x/g, 'ks').replace(/z/g, 's')
  const premiere = /[aeiou]/.test(s[0]) ? 'a' : s[0]
  let reste = s.slice(1).replace(/[aeiouh]/g, '').replace(/(.)\1+/g, '$1')
  if (reste.length > 2) reste = reste.replace(/s$/, '')
  return premiere + reste
}

const prenomsCles = (ind: Individu) => cleGeneWeb(ind.prenom).split(' ').filter(Boolean).map(clePrenom)

// ——— Dates et lieux ———

const NAISSANCE = ['BIRT', 'BAPM', 'CHR']
const DECES = ['DEAT', 'BURI', 'CREM']

function premier(ind: Individu, tags: string[]) {
  for (const t of tags) {
    const e = ind.evenements.find((x) => x.tag === t && (x.date || x.lieu))
    if (e) return e
  }
  return undefined
}

/** Le nom d'une commune tel qu'il est écrit, d'après sa clé */
const communeLisible = new Map<string, string>()
function cleCommune(lieu?: string): string {
  if (!lieu) return ''
  const c = decouper(lieu).commune
  const k = cleGeneWeb(c)
  if (k && !communeLisible.has(k)) communeLisible.set(k, c)
  return k
}
const lisible = (k: string) => communeLisible.get(k) ?? k
const naissance = (ind?: Individu) => (ind ? annee(premier(ind, NAISSANCE)?.date) : undefined)
const deces = (ind?: Individu) => (ind ? annee(premier(ind, DECES)?.date) : undefined)

function mariage(arbre: Arbre, ind: Individu) {
  for (const f of ind.fams) {
    const e = arbre.familles.get(f)?.evenements.find((x) => x.tag === 'MARR' && (x.date || x.lieu))
    if (e) return e
  }
  return undefined
}

/** Toutes les communes où la personne a laissé une trace */
function communesDe(arbre: Arbre, ind: Individu): Set<string> {
  const c = new Set<string>()
  for (const e of ind.evenements) if (e.lieu) c.add(cleCommune(e.lieu))
  for (const f of ind.fams) for (const e of arbre.familles.get(f)?.evenements ?? []) if (e.lieu) c.add(cleCommune(e.lieu))
  c.delete('')
  return c
}

function vide(arbre: Arbre, ind: Individu): boolean {
  if (ind.evenements.some((e) => e.date || e.lieu)) return false
  return !ind.fams.some((f) => arbre.familles.get(f)?.evenements.some((e) => e.date || e.lieu))
}

/** Date exacte (jour, mois, année) du premier événement de ce genre, en jours depuis l'an 0 */
function jourExact(ind: Individu, tags: string[]): { jours: number; j: number; m: number } | undefined {
  for (const t of tags) {
    const e = ind.evenements.find((x) => x.tag === t && x.date)
    if (!e) continue
    const d = e.date!.debut
    if (e.date!.qualif || !d?.jour || !d.mois) return undefined
    return { jours: d.annee * 365.25 + (d.mois - 1) * 30.44 + d.jour, j: d.jour, m: d.mois }
  }
  return undefined
}

/**
 * Deux dates exactes du même fait : la même date (ou le même jour, à un an près : une faute de frappe), une naissance et un baptême
 * à quelques jours, ou une contradiction (plus d'un mois d'écart)
 */
function datesExactes(a: Individu, b: Individu, tags: string[], quoi: string): { indice?: string; bonus: number; contredit: boolean } {
  const x = jourExact(a, tags)
  const y = jourExact(b, tags)
  if (!x || !y) return { bonus: 0, contredit: false }
  const ecart = Math.abs(x.jours - y.jours)
  if (ecart < 1) return { indice: `${quoi} le même jour`, bonus: 2, contredit: false }
  if (x.j === y.j && x.m === y.m && ecart < 370) return { indice: `${quoi} le même jour, à un an près`, bonus: 1, contredit: false }
  if (ecart <= 31) return { bonus: 0, contredit: false }
  return { bonus: 0, contredit: true }
}

// ——— Morceaux de l'arbre ———

/** Les morceaux de l'arbre : des personnes reliées par des liens de famille (parents, conjoints, enfants) */
export function composantes(arbre: Arbre): string[][] {
  const pere = new Map<string, string>()
  const trouver = (x: string): string => {
    let r = x
    while (pere.get(r) !== r) r = pere.get(r)!
    let y = x
    while (pere.get(y) !== r) { const s = pere.get(y)!; pere.set(y, r); y = s }
    return r
  }
  for (const id of arbre.individus.keys()) pere.set(id, id)
  for (const fam of arbre.familles.values()) {
    const m = [fam.mari, fam.femme, ...fam.enfants].filter((x): x is string => !!x && arbre.individus.has(x))
    for (let i = 1; i < m.length; i++) {
      const a = trouver(m[0]), b = trouver(m[i])
      if (a !== b) pere.set(a, b)
    }
  }
  const groupes = new Map<string, string[]>()
  for (const id of arbre.individus.keys()) {
    const r = trouver(id)
    const l = groupes.get(r)
    if (l) l.push(id)
    else groupes.set(r, [id])
  }
  return [...groupes.values()].sort((a, b) => b.length - a.length)
}

const numero = (id: string) => Number(id.replace(/\D/g, '')) || 0

// ——— Le bloc principal, indexé ———

interface Couple {
  id: string
  /** Communes du mariage et des naissances des enfants */
  communes: Set<string>
  /** Années de naissance des enfants, triées */
  enfants: number[]
  /** Clés des prénoms des enfants, avec leur année */
  prenoms: [string, number | undefined][]
  debut: number
  fin: number
  /** Premier prénom du père et du grand-père paternel */
  prenomsAieux: Set<string>
}

function couple(arbre: Arbre, id: string): Couple | undefined {
  const fam = arbre.familles.get(id)
  if (!fam?.mari) return undefined
  const mari = arbre.individus.get(fam.mari)
  const femme = fam.femme ? arbre.individus.get(fam.femme) : undefined
  if (!mari) return undefined
  const communes = new Set<string>()
  const marr = fam.evenements.find((e) => e.tag === 'MARR')
  if (marr?.lieu) communes.add(cleCommune(marr.lieu))
  const enfants: number[] = []
  const prenoms: [string, number | undefined][] = []
  for (const e of fam.enfants) {
    const ind = arbre.individus.get(e)
    if (!ind) continue
    const n = premier(ind, NAISSANCE)
    const y = annee(n?.date)
    if (y !== undefined) enfants.push(y)
    if (n?.lieu) communes.add(cleCommune(n.lieu))
    const p = prenomsCles(ind)[0]
    if (p) prenoms.push([p, y])
  }
  communes.delete('')
  enfants.sort((a, b) => a - b)
  const ym = annee(marr?.date)
  const debut = ym ?? (enfants.length ? enfants[0] - 2 : undefined)
  if (debut === undefined) return undefined
  let fin = enfants.length ? Math.max(enfants[enfants.length - 1] + 6, debut + 10) : debut + 20
  const nm = naissance(femme)
  if (nm !== undefined) fin = Math.min(fin, nm + 48)
  const dm = deces(femme)
  if (dm !== undefined) fin = Math.min(fin, dm)
  const dp = deces(mari)
  if (dp !== undefined) fin = Math.min(fin, dp + 1)
  const prenomsAieux = new Set<string>()
  const pp = prenomsCles(mari)[0]
  if (pp) prenomsAieux.add(pp)
  const gp = parents(arbre, mari).pere
  const pgp = gp ? prenomsCles(gp)[0] : undefined
  if (pgp) prenomsAieux.add(pgp)
  return { id, communes, enfants, prenoms, debut, fin, prenomsAieux }
}

// ——— Analyse ———

export function branches(arbre: Arbre, racine: string): Branches {
  const morceaux = composantes(arbre)
  const principalListe = morceaux.find((m) => m.includes(racine)) ?? morceaux[0] ?? []
  const principal = new Set(principalListe)

  // Le bloc principal, par nom et premier prénom (doublons), par nom du mari (couples), par nom et commune (patronymes)
  const parNomPrenom = new Map<string, Individu[]>()
  const couplesParNom = new Map<string, string[]>()
  const nomsPrincipal = new Map<string, Map<string, number>>()
  for (const id of principal) {
    const ind = arbre.individus.get(id)!
    const s = squelette(ind.nom)
    if (!s) continue
    const p = prenomsCles(ind)[0]
    if (p) {
      const k = s + '|' + p
      const l = parNomPrenom.get(k)
      if (l) l.push(ind)
      else parNomPrenom.set(k, [ind])
    }
    let c = nomsPrincipal.get(s)
    if (!c) nomsPrincipal.set(s, (c = new Map()))
    c.set('', (c.get('') ?? 0) + 1)
    for (const k of communesDe(arbre, ind)) c.set(k, (c.get(k) ?? 0) + 1)
    if (ind.sexe !== 'F') {
      for (const f of ind.fams) {
        if (arbre.familles.get(f)?.mari !== id) continue
        const l = couplesParNom.get(s)
        if (l) l.push(f)
        else couplesParNom.set(s, [f])
      }
    }
  }
  const fiches = new Map<string, Fiche>()
  const ficheDe = (ind: Individu) => {
    let f = fiches.get(ind.id)
    if (!f) fiches.set(ind.id, (f = fiche(arbre, ind)))
    return f
  }
  const couples = new Map<string, Couple | undefined>()
  const coupleDe = (id: string) => {
    if (!couples.has(id)) couples.set(id, couple(arbre, id))
    return couples.get(id)
  }
  const { parPersonne } = liensDeLArbre(arbre)

  const blocs: Bloc[] = []
  for (const membres of morceaux) {
    if (membres === principalListe) continue
    membres.sort((a, b) => numero(a) - numero(b))
    const inds = membres.map((id) => arbre.individus.get(id)!)
    const racines = inds.filter((i) => { const p = parents(arbre, i); return !p.pere && !p.mere })
      .sort((a, b) => (naissance(a) ?? 9999) - (naissance(b) ?? 9999)).map((i) => i.id)
    const noms = new Map<string, number>()
    const communes = new Map<string, number>()
    let debut: number | undefined, fin: number | undefined, sources = 0
    for (const ind of inds) {
      if (ind.nom) noms.set(ind.nom, (noms.get(ind.nom) ?? 0) + 1)
      for (const e of ind.evenements) {
        if (e.lieu) { const c = decouper(e.lieu).commune; if (c) communes.set(c, (communes.get(c) ?? 0) + 1) }
        const y = annee(e.date)
        if (y !== undefined) { debut = Math.min(debut ?? y, y); fin = Math.max(fin ?? y, y) }
      }
      if (ind.sources.length || ind.evenements.some((e) => e.sources.length)) sources++
    }
    const tri = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    const bloc: Bloc = {
      id: membres[0], membres, racines, noms: tri(noms), communes: tri(communes), debut, fin, sources, categorie: 'sans-piste', propositions: [],
    }
    blocs.push(bloc)
    if (inds.length === 1 && vide(arbre, inds[0])) { bloc.categorie = 'annexe'; continue }

    const props: Proposition[] = []
    // Doublons : la même personne des deux côtés
    for (const ind of inds) {
      const s = squelette(ind.nom)
      const p = prenomsCles(ind)
      if (!s || !p.length) continue
      const x = ficheDe(ind)
      for (const autre of parNomPrenom.get(s + '|' + p[0]) ?? []) {
        if (!prenomsCompatibles(p, prenomsCles(autre))) continue
        const d = comparer(arbre, x, ficheDe(autre))
        if (!d) continue
        const indices = [...d.indices]
        let score = d.score
        const n = datesExactes(ind, autre, NAISSANCE, 'né')
        const m = datesExactes(ind, autre, DECES, 'mort')
        if (n.contredit || m.contredit) continue
        for (const x of [n, m]) if (x.indice) { indices.unshift(x.indice); score += x.bonus }
        if (cleGeneWeb(ind.nom) !== cleGeneWeb(autre.nom)) { indices.unshift(`nom écrit autrement (${autre.nom})`); score-- }
        if (cleGeneWeb(ind.prenom) !== cleGeneWeb(autre.prenom)) indices.unshift(`prénom écrit autrement (${autre.prenom})`)
        if (score >= 2) props.push({ categorie: 'doublon', a: ind.id, b: autre.id, indices, score })
      }
    }
    // Racines qui pourraient être l'enfant d'un couple du bloc principal
    for (const id of racines) {
      const ind = arbre.individus.get(id)!
      const s = squelette(ind.nom)
      if (!s) continue
      const n = premier(ind, NAISSANCE)
      let y = annee(n?.date)
      let marge = 0
      let commune = cleCommune(n?.lieu)
      const m = mariage(arbre, ind)
      if (y === undefined) {
        const ym = annee(m?.date)
        if (ym === undefined) continue
        y = ym - 27
        marge = 10
      }
      const communesInd = commune ? new Set([commune]) : communesDe(arbre, ind)
      if (!commune && m?.lieu) commune = cleCommune(m.lieu)
      const p = prenomsCles(ind)[0]
      const candidats: Proposition[] = []
      for (const f of couplesParNom.get(s) ?? []) {
        const c = coupleDe(f)
        if (!c) continue
        if (y + marge < c.debut || y - marge > c.fin) continue
        const communs = [...communesInd].filter((k) => c.communes.has(k))
        if (!communs.length) continue
        // un enfant du couple porte déjà ce prénom à la même époque : c'est un doublon ou un homonyme, pas un enfant de plus
        if (p && c.prenoms.some(([q, yq]) => q === p && (yq === undefined || Math.abs(yq - y!) <= 1 + marge))) continue
        const e = ind.sexe === 'F' ? 'e' : ''
        const indices = [marge ? `né${e} vers ${y} (marié${e} en ${y + 27})` : `né${e} en ${y}`, `enfants du couple nés à ${communs.map(lisible).join(', ')}`]
        let score = 2
        const mari = arbre.individus.get(arbre.familles.get(f)!.mari!)!
        if (cleGeneWeb(mari.nom) !== cleGeneWeb(ind.nom)) { score--; indices.push(`nom écrit autrement (${mari.nom})`) }
        if (c.enfants.length && y >= c.enfants[0] && y <= c.enfants[c.enfants.length - 1]) {
          score++
          const avant = c.enfants.filter((e) => e <= y!).pop()
          const apres = c.enfants.find((e) => e >= y!)
          indices.push(avant !== undefined && apres !== undefined && apres - avant >= 3 ? `dans un creux de la fratrie (${avant}–${apres})` : 'parmi les naissances de la fratrie')
          if (avant !== undefined && apres !== undefined && apres - avant >= 3) score++
        } else indices.push(`dans les années du couple (${c.debut}–${c.fin})`)
        if (p && c.prenomsAieux.has(p) && ind.sexe === 'M') { score++; indices.push('prénom du père ou du grand-père') }
        if (marge) score--
        candidats.push({ categorie: 'enfant', a: id, famille: f, indices, score })
      }
      candidats.sort((a, b) => b.score - a.score)
      // dans une grande ville, beaucoup de couples du même nom : la piste vaut moins
      const malus = candidats.length > 6 ? 2 : candidats.length > 3 ? 1 : 0
      if (candidats.length > 1) for (const c of candidats) { c.indices.push(`${candidats.length} couples possibles`); c.score -= malus }
      props.push(...candidats.slice(0, 3))
    }
    // Témoins, parrains et marraines
    for (const id of membres) {
      for (const f of parPersonne.get(id) ?? []) {
        if (f.type === 'famille') continue
        const autre = f.a === id ? f.b : f.a
        if (!principal.has(autre)) continue
        props.push({ categorie: 'pont', a: id, b: autre, indices: [decrire(arbre, f, id)], score: f.type === 'cotemoin' ? 1 : 2 })
      }
    }
    // Le même nom dans le bloc principal
    const vus = new Set<string>()
    for (const ind of inds) {
      const s = squelette(ind.nom)
      if (!s || vus.has(s)) continue
      const c = nomsPrincipal.get(s)
      if (!c) continue
      vus.add(s)
      const communs = [...communesDe(arbre, ind)].filter((k) => c.has(k))
      props.push({
        categorie: 'patronyme', a: ind.id,
        indices: communs.length
          ? [`nom ${ind.nom} (ou une variante) porté dans le bloc principal à ${communs.map((k) => `${lisible(k)} (${c.get(k)})`).join(', ')}`]
          : [`nom ${ind.nom} (ou une variante) porté par ${c.get('')} personne${c.get('')! > 1 ? 's' : ''} du bloc principal, ailleurs`],
        score: communs.length ? 2 : 1,
      })
    }
    const rang = (c: Categorie) => ORDRE_CATEGORIES.indexOf(c)
    props.sort((a, b) => rang(a.categorie) - rang(b.categorie) || b.score - a.score)
    bloc.propositions = props
    if (props.length) bloc.categorie = props[0].categorie
  }
  const rang = (c: Categorie) => ORDRE_CATEGORIES.indexOf(c)
  const meilleur = (b: Bloc) => b.propositions[0]?.score ?? 0
  blocs.sort((a, b) => rang(a.categorie) - rang(b.categorie) || meilleur(b) - meilleur(a) || b.membres.length - a.membres.length || numero(a.id) - numero(b.id))
  return { principal, blocs }
}
