// Branches isolées : les morceaux de l'arbre qui ne tiennent pas à la personne de départ, et ce qui pourrait les y rattacher.

import { useMemo, useState } from 'preact/hooks'
import type { Donnees } from '../lib/donnees'
import { branches, CATEGORIES, ORDRE_CATEGORIES, type Bloc, type Categorie, type Proposition } from '../lib/branches'
import { telecharger, versCsv } from '../lib/csv'
import { nombre } from '../lib/format'
import { nomComplet } from '../lib/parente'
import { Personne, Pagination } from './commun'

const PAR_PAGE = 30
const MAX_PROPOSITIONS = 4

const ACTION: Record<Categorie, string> = {
  doublon: 'Fusionner les deux fiches',
  enfant: 'Chercher le baptême, puis ajouter comme enfant du couple',
  pont: 'Chercher la parenté entre les deux personnes',
  patronyme: 'Chercher l’ascendance de la racine dans les registres',
  'sans-piste': '',
  annexe: '',
}

export function Branches({ d }: { d: Donnees }) {
  const r = useMemo(() => branches(d.arbre, d.racine), [d])
  const [categorie, setCategorie] = useState<Categorie | ''>('')
  const [page, setPage] = useState(0)
  const compte = useMemo(() => {
    const c = new Map<Categorie, { blocs: number; personnes: number }>()
    for (const b of r.blocs) {
      const x = c.get(b.categorie) ?? { blocs: 0, personnes: 0 }
      x.blocs++
      x.personnes += b.membres.length
      c.set(b.categorie, x)
    }
    return c
  }, [r])
  const liste = useMemo(() => (categorie ? r.blocs.filter((b) => b.categorie === categorie) : r.blocs), [r, categorie])
  const hors = r.blocs.reduce((s, b) => s + b.membres.length, 0)
  const nom = (id?: string) => (id ? nomComplet(d.arbre.individus.get(id)!) : '')
  const lienFiche = (id?: string) => { const i = id ? d.arbre.individus.get(id) : undefined; return (i && d.lien(i)) ?? '' }

  const exporter = () => {
    const lignes: (string | number)[][] = [['Bloc', 'Catégorie', 'Personnes', 'Noms', 'Communes', 'Début', 'Fin', 'Personne du bloc', 'Fiche', 'Bloc principal', 'Fiche', 'Couple', 'Indices', 'Score', 'Action']]
    for (const b of r.blocs) {
      const base = [b.id, CATEGORIES[b.categorie], b.membres.length, b.noms.slice(0, 3).map((x) => x[0]).join(', '), b.communes.slice(0, 3).map((x) => x[0]).join(', '), b.debut ?? '', b.fin ?? '']
      if (!b.propositions.length) { lignes.push([...base, nom(b.racines[0] ?? b.membres[0]), lienFiche(b.racines[0] ?? b.membres[0]), '', '', '', '', '', '']); continue }
      for (const p of b.propositions) {
        const f = p.famille ? d.arbre.familles.get(p.famille) : undefined
        lignes.push([...base, nom(p.a), lienFiche(p.a), nom(p.b), lienFiche(p.b), f ? `${nom(f.mari)} × ${nom(f.femme)}` : '', p.indices.join(' · '), p.score, ACTION[p.categorie]])
      }
    }
    telecharger('branches-isolees.csv', versCsv(lignes))
  }

  const proposition = (p: Proposition, i: number) => {
    const f = p.famille ? d.arbre.familles.get(p.famille) : undefined
    return (
      <li key={i}>
        <span class={'br-etiquette br-' + p.categorie}>{p.categorie}</span>{' '}
        <Personne d={d} id={p.a} annees />
        {p.b && <> → <Personne d={d} id={p.b} annees /></>}
        {f && <> → enfant de {f.mari ? <Personne d={d} id={f.mari} annees /> : '?'} × {f.femme ? <Personne d={d} id={f.femme} annees /> : '?'}</>}
        <br /><span class="aide">{p.indices.join(' · ')}</span>
      </li>
    )
  }

  const ligne = (b: Bloc) => (
    <tr key={b.id}>
      <td>{nombre(b.membres.length)}</td>
      <td>{b.noms.slice(0, 3).map((x) => x[0]).join(', ')}<br /><span class="aide">{b.communes.slice(0, 3).map((x) => x[0]).join(', ')}{b.debut !== undefined && ` · ${b.debut}–${b.fin}`}</span></td>
      <td>{b.racines.length ? <Personne d={d} id={b.racines[0]} annees /> : <Personne d={d} id={b.membres[0]} annees />}
        {b.racines.length > 1 && <span class="aide"> et {b.racines.length - 1} autre{b.racines.length > 2 ? 's' : ''}</span>}</td>
      <td>
        {b.propositions.length ? <ul class="br-propositions">{b.propositions.slice(0, MAX_PROPOSITIONS).map(proposition)}</ul> : <span class="aide">{CATEGORIES[b.categorie]}</span>}
        {b.propositions.length > MAX_PROPOSITIONS && <span class="aide">et {b.propositions.length - MAX_PROPOSITIONS} autre{b.propositions.length - MAX_PROPOSITIONS > 1 ? 's' : ''} piste{b.propositions.length - MAX_PROPOSITIONS > 1 ? 's' : ''}</span>}
        {b.membres.length > 1 && (
          <details><summary class="aide">Les {nombre(b.membres.length)} personnes</summary>
            <ul class="br-membres">{b.membres.map((id) => <li key={id}><Personne d={d} id={id} annees /></li>)}</ul>
          </details>
        )}
      </td>
    </tr>
  )

  return (
    <section class="ecran">
      <header class="titre-ecran">
        <h1>Branches isolées</h1>
        <p class="sous-titre">
          {r.blocs.length
            ? `${nombre(hors)} personne${hors > 1 ? 's' : ''} en ${nombre(r.blocs.length)} morceau${r.blocs.length > 1 ? 'x' : ''} sans lien avec la personne de départ, dont le bloc compte ${nombre(r.principal.size)} personnes.`
            : 'Toutes les personnes de l’arbre sont reliées à la personne de départ.'}
        </p>
      </header>
      <p class="aide">
        Un morceau est un ensemble de personnes reliées entre elles par des parents, des conjoints ou des enfants, mais pas au bloc de la personne de départ.
        Pour chacun, la meilleure piste : une personne déjà présente dans le bloc principal (même nom à l’orthographe près, prénoms et dates compatibles),
        un couple du même nom qui a eu des enfants dans la même commune à la même époque, un témoin, un parrain ou une marraine commun, ou seulement le même nom.
        Ce ne sont que des pistes : un acte doit confirmer chaque rattachement avant de fusionner ou de relier les fiches sur Geneanet.
      </p>
      {r.blocs.length > 0 && (
        <p class="aide">
          <label>Piste{' '}
            <select value={categorie} onChange={(e) => { setCategorie(e.currentTarget.value as Categorie | ''); setPage(0) }}>
              <option value="">Toutes ({nombre(r.blocs.length)})</option>
              {ORDRE_CATEGORIES.filter((c) => compte.has(c)).map((c) => (
                <option key={c} value={c}>{CATEGORIES[c]} ({nombre(compte.get(c)!.blocs)} morceaux, {nombre(compte.get(c)!.personnes)} personnes)</option>
              ))}
            </select>
          </label>{' '}
          <button type="button" class="bouton discret" onClick={exporter}>Exporter (CSV)</button>
        </p>
      )}
      {liste.length > 0 && (
        <div class="tableau-conteneur">
          <table class="tableau">
            <thead><tr><th>Pers.</th><th>Noms et lieux</th><th>Racine</th><th>Pistes</th></tr></thead>
            <tbody>{liste.slice(page * PAR_PAGE, (page + 1) * PAR_PAGE).map(ligne)}</tbody>
          </table>
        </div>
      )}
      <Pagination page={page} pages={Math.ceil(liste.length / PAR_PAGE)} aller={setPage} />
    </section>
  )
}
