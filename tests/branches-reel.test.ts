// Essai sur un vrai fichier : GED=/chemin/fichier.ged [SORTIE=dossier] npx vitest run tests/branches-reel.test.ts
// Avec SORTIE, écrit blocs.csv, propositions.csv et annexe_isoles.csv (les livrables du rapport « Branches isolées »).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { test } from 'vitest'
import { decoder } from '../src/lib/gedcom/lecture'
import { lireArbre } from '../src/lib/gedcom/arbre'
import { branches, CATEGORIES, ORDRE_CATEGORIES } from '../src/lib/branches'
import { versCsv } from '../src/lib/csv'
import { adresseDevinee, lienGeneWeb } from '../src/lib/geneanet'
import { nomComplet } from '../src/lib/parente'

test.skipIf(!process.env.GED)('branches isolées, fichier réel', () => {
  const t = performance.now()
  const arbre = lireArbre(decoder(readFileSync(process.env.GED!)))
  const r = branches(arbre, process.env.RACINE ?? '@I1@')
  const hors = r.blocs.reduce((s, b) => s + b.membres.length, 0)
  console.log('principal', r.principal.size, 'blocs', r.blocs.length, 'personnes', hors, 'seules', r.blocs.filter((b) => b.membres.length === 1).length, Math.round(performance.now() - t), 'ms')
  for (const c of ORDRE_CATEGORIES) {
    const l = r.blocs.filter((b) => b.categorie === c)
    console.log(c, l.length, 'blocs', l.reduce((s, b) => s + b.membres.length, 0), 'personnes')
  }
  const sortie = process.env.SORTIE
  if (!sortie) return
  mkdirSync(sortie, { recursive: true })
  const adresse = adresseDevinee(arbre.origine)
  const ind = (id?: string) => (id ? arbre.individus.get(id) : undefined)
  const nom = (id?: string) => { const i = ind(id); return i ? nomComplet(i) : '' }
  const lien = (id?: string) => { const i = ind(id); return (i && lienGeneWeb(adresse, i)) ?? '' }
  const ev = (id: string | undefined, tags: string[]) => {
    const e = ind(id)?.evenements.find((x) => tags.includes(x.tag) && (x.date || x.lieu))
    return e ? [e.date?.texte, e.lieu].filter(Boolean).join(', ') : ''
  }
  const blocs: (string | number)[][] = [['Bloc', 'Catégorie', 'Personnes', 'Avec source', 'Noms', 'Communes', 'Début', 'Fin', 'Racine', 'Naissance', 'Fiche', 'Pistes']]
  const props: (string | number)[][] = [['Bloc', 'Personnes du bloc', 'Piste', 'Score', 'Personne du bloc', 'Naissance', 'Fiche', 'Bloc principal', 'Naissance', 'Fiche', 'Couple (mari × femme)', 'Fiche du mari', 'Indices']]
  const annexe: (string | number)[][] = [['Id', 'Personne', 'Fiche', 'Sources', 'Note']]
  for (const b of r.blocs) {
    const rac = b.racines[0] ?? b.membres[0]
    blocs.push([b.id, CATEGORIES[b.categorie], b.membres.length, b.sources, b.noms.slice(0, 4).map((x) => `${x[0]} (${x[1]})`).join(', '), b.communes.slice(0, 4).map((x) => `${x[0]} (${x[1]})`).join(', '), b.debut ?? '', b.fin ?? '', nom(rac), ev(rac, ['BIRT', 'BAPM', 'CHR']), lien(rac), b.propositions.length])
    if (b.categorie === 'annexe') {
      const i = ind(b.membres[0])!
      annexe.push([i.id, nom(i.id), lien(i.id), [...i.sources, ...i.evenements.flatMap((e) => e.sources)].join(' | '), (i.note ?? '').replace(/\s+/g, ' ').slice(0, 300)])
    }
    for (const p of b.propositions) {
      if (p.categorie === 'patronyme' && b.propositions[0].categorie !== 'patronyme') continue
      const f = p.famille ? arbre.familles.get(p.famille) : undefined
      props.push([b.id, b.membres.length, CATEGORIES[p.categorie], p.score, nom(p.a), ev(p.a, ['BIRT', 'BAPM', 'CHR']), lien(p.a), nom(p.b), ev(p.b, ['BIRT', 'BAPM', 'CHR']), lien(p.b),
        f ? `${nom(f.mari)} × ${nom(f.femme)}` : '', f ? lien(f.mari) : '', p.indices.join(' · ')])
    }
  }
  writeFileSync(sortie + '/blocs.csv', versCsv(blocs))
  writeFileSync(sortie + '/propositions.csv', versCsv(props))
  writeFileSync(sortie + '/annexe_isoles.csv', versCsv(annexe))
})
