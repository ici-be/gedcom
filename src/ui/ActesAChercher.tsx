// Les actes à chercher : une ligne par acte (naissance, mariage, décès) non sourcé, avec les actes proches déjà sourcés
// dont le registre aide à retrouver celui qui manque.

import type { ComponentChildren } from 'preact'
import { Fragment } from 'preact'
import { useEffect, useMemo, useState } from 'preact/hooks'
import type { Donnees, Perimetre } from '../lib/donnees'
import type { Ancetre } from '../lib/parente'
import { comparerSosa, dansBranche, etatParents } from '../lib/parente'
import { actesDe, indexerVoisins, NOMS_TYPES, type ActeManquant, type TypeActe, type Voisin } from '../lib/actes-manquants'
import { aChercher, type Etat } from '../lib/suivi'
import { decouperLieu } from '../lib/communes'
import { libelle, NOMS_ETATS, nombre } from '../lib/format'
import { telecharger, versCsv } from '../lib/csv'
import { ecrire, lire } from '../lib/stockage'
import type { Individu } from '../lib/gedcom/arbre'
import { parentsCorrespondent, type QuelEtat, type QuelsParents } from './Individus'
import { ChoixPerimetre, DateLieu, EffacerFiltres, EnTeteTri, Pagination, Pastille, Personne, normaliser, useImpression, lignesAffichees, AvisImpression } from './commun'

type TriActes = 'sosa' | 'annee' | 'lieu' | 'distance'
type QuelSite = '' | 'familysearch' | 'agatha' | 'autre'

interface Filtres {
  recherche: string
  lieu: string
  types: TypeActe[]
  etat: QuelEtat
  genMin: string
  genMax: string
  branche: string
  parents: QuelsParents
  proche: boolean
  site: QuelSite
  groupe: boolean
  tri: TriActes
  sens: 1 | -1
}

const FILTRES: Filtres = { recherche: '', lieu: '', types: [], etat: 'a-faire', genMin: '', genMax: '', branche: '', parents: 'tous', proche: false, site: '', groupe: false, tri: 'sosa', sens: 1 }
const SANS_FILTRE: Partial<Filtres> = { recherche: '', lieu: '', types: [], etat: 'tout', genMin: '', genMax: '', branche: '', parents: 'tous', proche: false, site: '' }
const PAR_PAGE = 100
const TYPES: TypeActe[] = ['naissance', 'mariage', 'deces']
const SITES: Record<string, string> = { familysearch: 'FamilySearch', agatha: 'Agatha', autre: 'autre site' }

interface Ligne {
  acte: ActeManquant
  /** Celui des conjoints (ou la personne) dont le numéro Sosa est le plus proche */
  anc?: Ancetre
  fratrie: boolean
  parents: ReturnType<typeof etatParents>[]
}

function etatCorrespond(e: Etat, voulu: QuelEtat): boolean {
  switch (voulu) {
    case 'tout': return true
    case 'a-faire': return aChercher(e)
    case 'non-source': return e !== 'source'
    case 'sans-source': return e === 'sans-source'
    case 'manquant': return e === 'manquant'
    case 'introuvable': return e === 'introuvable'
    case 'complet': return e === 'source'
  }
}

const signe = (n: number) => (n > 0 ? '+' + n : n < 0 ? '−' + Math.abs(n) : '0')

/** « Baptême de Pierre Dupont, 1740 (−2 ans) » */
function texteVoisin(v: Voisin): string {
  const ecart = v.ecart === undefined ? '' : ` (${signe(v.ecart)} an${Math.abs(v.ecart) > 1 ? 's' : ''})`
  return `${NOMS_TYPES[v.type]} ${v.qui}${v.annee === undefined ? '' : ', ' + v.annee}${ecart}`
}

function raison(v: Voisin): string {
  return [v.palier < 3 ? (v.palier === 1 ? 'même commune, même type d’acte' : 'même commune') : '', v.famille ? 'famille' : ''].filter(Boolean).join(' · ') || 'famille'
}

function LienVoisin({ v }: { v: Voisin }) {
  return (
    <span class="voisin">
      <a href={v.url} target="_blank" rel="noopener noreferrer" title={raison(v) + ' · ouvrir l’image du registre'}>{texteVoisin(v)}</a>
      <span class="site-voisin">{SITES[v.site]}</span>
      {v.palier === 3 && v.commune && <span class="site-voisin">{v.commune}</span>}
    </span>
  )
}

function communeAffichee(a: ActeManquant): string {
  return a.evenement?.lieu ? decouperLieu(a.evenement.lieu).nom : ''
}

export function ActesAChercher({ d, perimetre, setPerimetre, onglets }: { d: Donnees; perimetre: Perimetre; setPerimetre: (p: Perimetre) => void; onglets: ComponentChildren }) {
  const [f, setF] = useState<Filtres>(() => ({ ...FILTRES, ...lire<Partial<Filtres>>('filtres-actes', {}) }))
  const [page, setPage] = useState(0)
  const [ouvert, setOuvert] = useState<string | null>(null)
  const impression = useImpression()
  useEffect(() => ecrire('filtres-actes', f), [f])
  const changer = (m: Partial<Filtres>) => { setF({ ...f, ...m }); setPage(0) }
  const avecAncetres = perimetre !== 'tous'

  const index = useMemo(() => indexerVoisins(d.arbre), [d])
  const cache = useMemo(() => new Map<string, Voisin[]>(), [index])
  const voisinsDe = (a: ActeManquant): Voisin[] => {
    let v = cache.get(a.cle)
    if (!v) { v = a.etat === 'source' ? [] : index.voisins(a); cache.set(a.cle, v) }
    return v
  }

  const actifs = [
    f.recherche.trim() && `nom « ${f.recherche.trim()} »`,
    f.lieu.trim() && `lieu « ${f.lieu.trim()} »`,
    f.types.length > 0 && `actes : ${f.types.map((t) => NOMS_TYPES[t].toLowerCase()).join(', ')}`,
    f.etat !== 'tout' && `état : ${{ 'a-faire': 'à compléter', 'non-source': 'non sourcé', 'sans-source': 'sans source', manquant: 'manquant', introuvable: 'source introuvable', complet: 'sourcé', tout: '' }[f.etat]}`,
    avecAncetres && (f.genMin || f.genMax) && `générations ${f.genMin || '…'} à ${f.genMax || '…'}`,
    avecAncetres && f.branche && `branche ${f.branche}`,
    f.parents !== 'tous' && (f.parents === 'a-chercher' ? 'parents à chercher' : 'parents inconnus ou introuvables'),
    f.proche && 'avec acte proche',
    f.site && `proche sur ${SITES[f.site]}`,
  ].filter((x): x is string => !!x)

  const lignes = useMemo(() => {
    // une ligne par acte : un mariage n'apparaît qu'une fois, chez celui des conjoints au Sosa le plus proche
    const parCle = new Map<string, Ligne>()
    const ajouter = (ind: Individu, anc: Ancetre | undefined, fratrie: boolean) => {
      const s = d.suivis.get(ind.id)
      if (!s) return
      for (const acte of actesDe(d.arbre, ind, s)) {
        const avant = parCle.get(acte.cle)
        if (avant && !(anc && (!avant.anc || comparerSosa(anc.sosa, avant.anc.sosa) < 0))) continue
        parCle.set(acte.cle, { acte, anc, fratrie, parents: acte.personnes.map((p) => etatParents(d.arbre, d.arbre.individus.get(p) ?? ind)) })
      }
    }
    if (perimetre === 'tous') {
      for (const ind of d.arbre.individus.values()) ajouter(ind, d.ancetres.get(ind.id) ?? d.fratries.get(ind.id), !d.ancetres.has(ind.id) && d.fratries.has(ind.id))
    } else {
      for (const a of d.ancetres.values()) ajouter(d.arbre.individus.get(a.id)!, a, false)
      if (perimetre === 'ancetres-fratries') for (const a of d.fratries.values()) ajouter(d.arbre.individus.get(a.id)!, a, true)
    }
    const mots = normaliser(f.recherche).split(/\s+/).filter(Boolean)
    const lieu = normaliser(f.lieu.trim())
    const gMin = Number(f.genMin) || 0
    const gMax = Number(f.genMax) || Infinity
    const branche = /^\d+$/.test(f.branche) && f.branche !== '0' ? f.branche : ''
    const r = [...parCle.values()].filter((l) => {
      const a = l.acte
      if (f.types.length && !f.types.includes(a.type)) return false
      if (!etatCorrespond(a.etat, f.etat)) return false
      if (f.parents !== 'tous' && !l.parents.some((p) => parentsCorrespondent(p, f.parents))) return false
      if (mots.length) {
        const n = normaliser(a.personnes.map((p) => { const i = d.arbre.individus.get(p); return i ? i.prenom + ' ' + i.nom : '' }).join(' '))
        if (!mots.every((m) => n.includes(m))) return false
      }
      if (lieu && !(a.evenement?.lieu && normaliser(a.evenement.lieu).includes(lieu))) return false
      if (avecAncetres && l.anc) {
        if (l.anc.generation < gMin || l.anc.generation > gMax) return false
        if (branche && !dansBranche(l.anc.sosa, branche)) return false
      }
      return true
    })
    const parSosa = (a: Ligne, b: Ligne) => (a.anc && b.anc ? comparerSosa(a.anc.sosa, b.anc.sosa) || Number(a.fratrie) - Number(b.fratrie) : a.anc ? -1 : b.anc ? 1 : 0)
    const distance = (l: Ligne) => { const v = voisinsDe(l.acte)[0]; return v ? v.palier * 1000 + Math.abs(v.ecart ?? 999) : Infinity }
    // l'acte proche n'est cherché que pour ce qui reste après les autres filtres
    const gardes = f.proche || f.site ? r.filter((l) => { const v = voisinsDe(l.acte); return v.length > 0 && (!f.site || v.some((x) => x.site === f.site)) }) : r
    const cle = (l: Ligne): string | number => {
      switch (f.tri) {
        case 'annee': return l.acte.annee ?? 99999
        case 'lieu': return normaliser(communeAffichee(l.acte)) || '~'
        case 'distance': return distance(l)
        case 'sosa': return 0
      }
    }
    const cles = new Map(gardes.map((l) => [l.acte.cle, cle(l)]))
    gardes.sort((a, b) => {
      const x = cles.get(a.acte.cle)!
      const y = cles.get(b.acte.cle)!
      const groupe = f.groupe ? (normaliser(communeAffichee(a.acte)) || '~').localeCompare(normaliser(communeAffichee(b.acte)) || '~') : 0
      return groupe || f.sens * (x < y ? -1 : x > y ? 1 : 0) || parSosa(a, b) || (a.acte.annee ?? 0) - (b.acte.annee ?? 0)
    })
    return gardes
  }, [d, perimetre, f, avecAncetres, index])

  const pages = Math.ceil(lignes.length / PAR_PAGE)
  const visibles = lignesAffichees(lignes, page, PAR_PAGE, impression)
  const tri = { cle: f.tri, sens: f.sens }
  const trier = (t: { cle: TriActes; sens: 1 | -1 }) => changer({ tri: t.cle, sens: t.sens })
  const enTete = (t: TriActes, texte: string) => <EnTeteTri cle={t} texte={texte} tri={tri} trier={trier} />
  const afficheSosa = avecAncetres || lignes.some((l) => l.anc)
  const nomsActe = (a: ActeManquant) => a.personnes.map((p) => { const i = d.arbre.individus.get(p); return i ? `${i.nom} ${i.prenom}`.trim() : '' }).join(' × ')

  const exporter = () => {
    const entetes = ['Sosa', 'Génération', 'Acte', 'Personnes', 'État', 'Date', 'Lieu', 'Année estimée', 'Acte proche', 'Lien de l’acte proche', 'Site', 'Autres actes proches']
    const rangs = lignes.map((l) => {
      const a = l.acte
      const v = voisinsDe(a)
      return [
        l.anc ? (l.fratrie ? 'fratrie de ' : '') + l.anc.sosa : '', l.anc?.generation ?? '', a.evenement ? libelle(a.evenement) : NOMS_TYPES[a.type], nomsActe(a), NOMS_ETATS[a.etat],
        a.evenement?.date?.texte ?? '', a.evenement?.lieu ?? '', a.estimee && a.annee !== undefined ? a.annee : '',
        v[0] ? texteVoisin(v[0]) : '', v[0]?.url ?? '', v[0] ? SITES[v[0].site] : '', v.slice(1).map((x) => texteVoisin(x) + ' ' + x.url).join(' | '),
      ]
    })
    telecharger('actes-a-chercher.csv', versCsv([entetes, ...rangs]))
  }

  const basculerType = (t: TypeActe) => changer({ types: f.types.includes(t) ? f.types.filter((x) => x !== t) : [...f.types, t] })
  let derniere: string | undefined

  return (
    <section class="ecran">
      <header class="titre-ecran">
        <h1>Personnes</h1>
        <p class="sous-titre">Les actes à chercher, avec le registre d'un acte voisin déjà sourcé pour les retrouver.</p>
      </header>
      {onglets}

      <div class="filtres">
        <ChoixPerimetre valeur={perimetre} changer={(p) => { setPerimetre(p); setPage(0) }} />
        <label>
          <span>Nom</span>
          <input type="search" value={f.recherche} onInput={(e) => changer({ recherche: e.currentTarget.value })} placeholder="ex. Veyckemans" />
        </label>
        <label>
          <span>Lieu</span>
          <input type="search" value={f.lieu} onInput={(e) => changer({ lieu: e.currentTarget.value })} placeholder="ex. Malines" />
        </label>
        <fieldset class="cases-types">
          <legend>Actes</legend>
          {TYPES.map((t) => (
            <label key={t} class="case"><input type="checkbox" checked={f.types.includes(t)} onChange={() => basculerType(t)} /> {NOMS_TYPES[t]}</label>
          ))}
        </fieldset>
        <label>
          <span>État</span>
          <select value={f.etat} onChange={(e) => changer({ etat: e.currentTarget.value as QuelEtat })}>
            <option value="a-faire">À compléter</option>
            <option value="non-source">Non sourcé (introuvables compris)</option>
            <option value="sans-source">Sans source</option>
            <option value="manquant">Manquant</option>
            <option value="introuvable">Source introuvable</option>
            <option value="complet">Sourcé</option>
            <option value="tout">Tout afficher</option>
          </select>
        </label>
        {avecAncetres && (
          <>
            <label class="court">
              <span>Générations</span>
              <span class="intervalle">
                <input type="number" min="1" inputMode="numeric" value={f.genMin} onInput={(e) => changer({ genMin: e.currentTarget.value })} placeholder="de" aria-label="Génération minimale" />
                <input type="number" min="1" inputMode="numeric" value={f.genMax} onInput={(e) => changer({ genMax: e.currentTarget.value })} placeholder="à" aria-label="Génération maximale" />
              </span>
            </label>
            <label class="court" title="Ancêtres d'un Sosa : 2 = côté paternel, 3 = côté maternel">
              <span>Branche (Sosa)</span>
              <input type="number" min="1" inputMode="numeric" value={f.branche} onInput={(e) => changer({ branche: e.currentTarget.value })} placeholder="ex. 2" />
            </label>
          </>
        )}
        <label title="Parents absents de l'arbre : à chercher, ou notés inconnus ou introuvables">
          <span>Parents</span>
          <select value={f.parents} onChange={(e) => changer({ parents: e.currentTarget.value as QuelsParents })}>
            <option value="tous">Peu importe</option>
            <option value="a-chercher">À chercher</option>
            <option value="clos">Inconnus ou introuvables</option>
          </select>
        </label>
        <label title="Un acte sourcé, avec image de registre, dans la même commune à moins de 10 ans, ou dans la famille">
          <span>Acte proche</span>
          <select value={f.proche ? 'oui' : ''} onChange={(e) => changer({ proche: e.currentTarget.value === 'oui' })}>
            <option value="">Peu importe</option>
            <option value="oui">Avec un acte proche</option>
          </select>
        </label>
        <label>
          <span>Site de l'acte proche</span>
          <select value={f.site} onChange={(e) => changer({ site: e.currentTarget.value as QuelSite })}>
            <option value="">Tous</option>
            <option value="familysearch">FamilySearch</option>
            <option value="agatha">Agatha</option>
            <option value="autre">Autre</option>
          </select>
        </label>
        <label class="case" title="Regrouper les actes d'une même commune, pour les chercher dans le même registre">
          <input type="checkbox" checked={f.groupe} onChange={(e) => changer({ groupe: e.currentTarget.checked })} /> Regrouper par commune
        </label>
        <EffacerFiltres actifs={actifs} effacer={() => changer(SANS_FILTRE)} />
      </div>

      <div class="barre-resultats">
        <span><strong>{nombre(lignes.length)}</strong> acte{lignes.length > 1 ? 's' : ''}</span>
        <span class="legende">
          <Pastille etat="sans-source" /> sans source <Pastille etat="manquant" /> manquant <Pastille etat="introuvable" /> introuvable · <em>~</em> année estimée
        </span>
        <button type="button" class="bouton discret" onClick={exporter} disabled={!lignes.length}>Exporter en CSV</button>
      </div>

      <AvisImpression impression={impression} total={lignes.length} page={page} parPage={PAR_PAGE} />
      <div class="tableau-conteneur">
        <table class="tableau suivi actes-a-chercher">
          <thead>
            <tr>
              {afficheSosa && enTete('sosa', 'Sosa')}
              <th>Acte</th>
              {enTete('annee', 'Date')}
              {enTete('lieu', 'Lieu')}
              {enTete('distance', 'Acte proche')}
            </tr>
          </thead>
          <tbody>
            {visibles.map((l) => {
              const a = l.acte
              const v = voisinsDe(a)
              const estOuvert = ouvert === a.cle
              const commune = communeAffichee(a)
              const entete = f.groupe && commune !== derniere
              derniere = commune
              return (
                <Fragment key={a.cle}>
                  {entete && <tr class="groupe-commune"><th colSpan={afficheSosa ? 5 : 4}>{commune || 'Lieu inconnu'}</th></tr>}
                  <tr class={a.etat === 'introuvable' ? 'introuvable' : ''}>
                    {afficheSosa && (
                      <td class="sosa">
                        {l.anc && (
                          <>
                            {l.fratrie && <span class="fratrie" title={`Frère ou sœur du Sosa ${l.anc.sosa}`}>≈</span>}
                            <span class={l.fratrie ? '' : 'pastille-sosa'} title={`${l.anc.sosa} · génération ${l.anc.generation}`} style={l.fratrie ? undefined : { '--gc': `var(--g${(Math.max(l.anc.generation, 1) - 1) % 8 + 1})` }}>
                              {l.anc.sosa.length > 9 ? l.anc.sosa.slice(0, 7) + '…' : l.anc.sosa}
                            </span>
                            <span class="gen">G{l.anc.generation}</span>
                          </>
                        )}
                      </td>
                    )}
                    <td class="nom">
                      <span class="fait">
                        <Pastille etat={a.etat} introuvable={a.evenement?.introuvable} />
                        <span class="nom-bloc">
                          <strong>{a.evenement ? libelle(a.evenement) : NOMS_TYPES[a.type]}</strong>
                          <span>
                            {a.personnes.map((p, i) => <Fragment key={p}>{i > 0 && ' × '}<Personne d={d} id={p} prenoms={2} /></Fragment>)}
                          </span>
                        </span>
                      </span>
                    </td>
                    <td class="date-acte">{a.evenement?.date?.texte || (a.annee !== undefined ? <em title="Année estimée d'après la famille">~{a.annee}</em> : <span class="vide">—</span>)}</td>
                    <td>{a.evenement ? <DateLieu e={{ ...a.evenement, date: undefined }} /> : <span class="vide">—</span>}</td>
                    <td class="voisins">
                      {v.length ? (
                        <>
                          <LienVoisin v={v[0]} />
                          {v.length > 1 && (
                            <button type="button" class="deplier" aria-expanded={estOuvert} onClick={() => setOuvert(estOuvert ? null : a.cle)} title="Autres actes proches">
                              {estOuvert ? '▾' : '+' + (v.length - 1)}
                            </button>
                          )}
                          {estOuvert && <ul class="autres-voisins">{v.slice(1).map((x) => <li key={x.id}><LienVoisin v={x} /></li>)}</ul>}
                        </>
                      ) : <span class="vide">aucun acte proche</span>}
                    </td>
                  </tr>
                </Fragment>
              )
            })}
          </tbody>
        </table>
        {!lignes.length && <p class="aucun">Aucun acte ne correspond à ces critères.</p>}
      </div>
      <Pagination page={page} pages={pages} aller={(p) => { setPage(p); window.scrollTo({ top: 0 }) }} />
    </section>
  )
}
