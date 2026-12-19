import { describe, expect, test } from 'vitest'
import { lireArbre } from '../src/lib/gedcom/arbre'
import { suivi } from '../src/lib/suivi'
import { actesDe, indexerVoisins } from '../src/lib/actes-manquants'

const FS = (n: string) => `https://www.familysearch.org/ark:/61903/3:1:${n}`
const GED = `0 @I1@ INDI
1 NAME Jean /Dupont/
1 BAPM
2 DATE 12 MAR 1742
2 PLAC Malines, Anvers, Belgique
1 FAMC @F1@
0 @I2@ INDI
1 NAME Pierre /Dupont/
1 BAPM
2 DATE 3 JAN 1740
2 PLAC Malines, Anvers, Belgique
2 SOUR ${FS('AAAA-111')}
1 FAMC @F1@
0 @I3@ INDI
1 NAME Luc /Autre/
1 BAPM
2 DATE 1 JAN 1741
2 PLAC Malines, Anvers, Belgique
2 SOUR ${FS('BBBB-222')}
0 @F1@ FAM
1 CHIL @I1@
1 CHIL @I2@
0 @I4@ INDI
1 NAME Anne /Fisseau/
1 BAPM
2 DATE 1745
2 PLAC Givry, Hainaut, Belgique
2 SOUR ${FS('CCCC-333')}
0 @I6@ INDI
1 NAME Marie /Nord/
1 BAPM
2 DATE 1743
2 PLAC Obrechies, Nord, France
2 SOUR https://archivesdepartementales.lenord.fr/ark:/33518/abc
0 @I7@ INDI
1 NAME Paul /Nord/
1 BAPM
2 DATE 1745
2 PLAC Obrechies (Nord)
0 @I8@ INDI
1 NAME Vague /Date/
1 BAPM
2 DATE AFT 1741
2 PLAC Malines, Anvers, Belgique
0 @I5@ INDI
1 NAME Loin /Tain/
1 BAPM
2 DATE 1750
2 PLAC Malines, Anvers, Belgique
2 SOUR ${FS('DDDD-444')}
`
const a = lireArbre(GED)

describe('actes manquants', () => {
  test('un baptême sans source trouve les baptêmes sourcés de la même commune, à moins de 5 ans', () => {
    const jean = a.individus.get('@I1@')!
    const acte = actesDe(a, jean, suivi(a, jean, 2026)).find((x) => x.type === 'naissance')!
    expect(acte.etat).toBe('sans-source')
    const v = indexerVoisins(a).voisins(acte)
    // ni Anne Fisseau (autre commune), ni Loin Tain (8 ans d'écart)
    expect(v.map((x) => [x.qui, x.ecart])).toEqual([['Luc Autre', -1], ['Pierre Dupont', -2]])
  })

  test('les liens d’autres archives (AD Nord) comptent aussi', () => {
    const paul = a.individus.get('@I7@')!
    const acte = actesDe(a, paul, suivi(a, paul, 2026)).find((x) => x.type === 'naissance')!
    expect(indexerVoisins(a).voisins(acte).map((x) => [x.qui, x.nomSite])).toEqual([['Marie Nord', 'archivesdepartementales.lenord.fr']])
  })

  test('une date « après » est trop vague : pas d’acte proche', () => {
    const vague = a.individus.get('@I8@')!
    const acte = actesDe(a, vague, suivi(a, vague, 2026)).find((x) => x.type === 'naissance')!
    expect(acte.imprecise).toBe(true)
    expect(indexerVoisins(a).voisins(acte)).toEqual([])
  })
})
