import { expect, test } from 'vitest'
import { lireArbre } from '../src/lib/gedcom/arbre'
import { branches, composantes, squelette } from '../src/lib/branches'

// Bloc principal : Pierre Veyckemans × Marie Dubois, enfants nés à Ath en 1750 et 1756 ; leur fils Jean (1750)
// Morceau 1 : Jan Veeckmans, né à Ath en 1753 (enfant possible), et sa femme
// Morceau 2 : Joannes Veyckemans, né à Ath en 1750, mort en 1800 : doublon de Jean
// Morceau 3 : Anne Lambert, marraine de Jean
// Morceau 4 : une personne seule sans date ni lieu
const arbre = lireArbre(`0 @I1@ INDI
1 NAME Pierre /Veyckemans/
1 SEX M
0 @I2@ INDI
1 NAME Marie /Dubois/
1 SEX F
0 @I3@ INDI
1 NAME Jean /Veyckemans/
1 SEX M
1 BIRT
2 DATE 3 MAR 1750
2 PLAC Ath, Hainaut, Belgique
2 ASSO @I20@
3 RELA Godmother
1 DEAT
2 DATE 1800
0 @I4@ INDI
1 NAME Marie /Veyckemans/
1 SEX F
1 BIRT
2 DATE 1756
2 PLAC Ath, Hainaut, Belgique
0 @F1@ FAM
1 HUSB @I1@
1 WIFE @I2@
1 CHIL @I3@
1 CHIL @I4@
1 MARR
2 DATE 1749
2 PLAC Ath, Hainaut, Belgique
0 @I10@ INDI
1 NAME Jan /Veeckmans/
1 SEX M
1 BIRT
2 DATE 1753
2 PLAC Ath, Hainaut, Belgique
0 @I11@ INDI
1 NAME Anna /Peeters/
1 SEX F
0 @F2@ FAM
1 HUSB @I10@
1 WIFE @I11@
0 @I12@ INDI
1 NAME Joannes /Veyckemans/
1 SEX M
1 BIRT
2 DATE 1750
2 PLAC Ath, Hainaut, Belgique
1 DEAT
2 DATE 1800
0 @I13@ INDI
1 NAME Catharina /Smets/
1 SEX F
0 @F3@ FAM
1 HUSB @I12@
1 WIFE @I13@
0 @I20@ INDI
1 NAME Anne /Lambert/
1 SEX F
1 BIRT
2 DATE 1720
0 @I30@ INDI
1 NAME Inconnu /Personne/
`)

test('squelette des patronymes', () => {
  for (const n of ['Veyckemans', 'Veeckmans', 'Weyckmans', 'Wyckmans', 'Vekeman', 'Wijckmans']) expect(squelette(n)).toBe('vkmn')
  expect(squelette('Van den Bossche')).toBe(squelette('Vandenbossche'))
  expect(squelette('Dubois')).not.toBe('vkmn')
})

test('morceaux de l’arbre', () => {
  expect(composantes(arbre).map((c) => c.length)).toEqual([4, 2, 2, 1, 1])
})

test('classement des branches isolées', () => {
  const r = branches(arbre, '@I1@')
  expect(r.principal.size).toBe(4)
  const cat = Object.fromEntries(r.blocs.map((b) => [b.id, b.categorie]))
  expect(cat).toEqual({ '@I10@': 'enfant', '@I12@': 'doublon', '@I20@': 'pont', '@I30@': 'annexe' })
  const enfant = r.blocs.find((b) => b.id === '@I10@')!.propositions[0]
  expect(enfant.famille).toBe('@F1@')
  expect(enfant.indices.join(' ')).toContain('creux')
  const doublon = r.blocs.find((b) => b.id === '@I12@')!.propositions[0]
  expect(doublon.b).toBe('@I3@')
  expect(r.blocs.find((b) => b.id === '@I20@')!.propositions[0].b).toBe('@I3@')
})
