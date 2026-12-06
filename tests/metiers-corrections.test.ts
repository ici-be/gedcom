import { describe, expect, test } from 'vitest'
import { corriger } from '../src/lib/metiers-corrections'
import { regroupementDe } from '../src/lib/metiers-regroupements'

describe('libellés à revoir', () => {
  test('titre suivi d’un lieu : on garde le titre', () => {
    expect(corriger('Avoué de Waulsort et de Hastière')).toMatchObject({ categorie: 'Titre avec complément', proposition: 'Avoué' })
    expect(corriger('Bailli du Condroz')).toMatchObject({ proposition: 'Bailli' })
    expect(corriger('archevêque de Cologne')).toMatchObject({ proposition: 'Archevêque' })
    expect(corriger('Duc de Bavière')).toMatchObject({ proposition: 'Duc' })
    expect(corriger('Dame héritière de Jodion')).toMatchObject({ proposition: 'Dame' })
    expect(corriger('lieutenant-balli de Renaix')).toMatchObject({ proposition: 'Lieutenant-bailli' })
  })

  test('titre seul de noblesse : pas un métier', () => {
    expect(corriger('Roi')).toMatchObject({ categorie: 'Hors métiers' })
    // un office seul reste tel quel
    expect(corriger('Bailli')).toBeUndefined()
    expect(corriger('Mayeur')).toBeUndefined()
  })

  test('lieu en trop, précision, trait d’union', () => {
    expect(corriger('Laboureur propriétaire à Jouy')).toMatchObject({ categorie: 'Lieu en trop', proposition: 'Laboureur propriétaire' })
    expect(corriger('Musicienne (pianiste)')).toMatchObject({ categorie: 'Précision entre parenthèses', proposition: 'Musicienne' })
    expect(corriger('ouvrier-brasseur')).toMatchObject({ categorie: 'Trait d’union', proposition: 'Ouvrier brasseur' })
  })

  test('fautes et langues', () => {
    expect(corriger('maon')).toMatchObject({ categorie: 'Faute de frappe', proposition: 'Maçon' })
    expect(corriger('Metser')).toMatchObject({ categorie: 'Autre langue', proposition: 'Maçon' })
    expect(corriger('Retired')).toMatchObject({ proposition: 'Retraité' })
  })

  test('plusieurs métiers, pas des métiers, libellés corrects', () => {
    expect(corriger('tisserand et Maçon')).toMatchObject({ categorie: 'Plusieurs métiers', proposition: 'Tisserand, maçon' })
    expect(corriger('Henri')).toMatchObject({ categorie: 'Pas un métier' })
    expect(corriger('Cultivateur')).toBeUndefined()
    expect(corriger('Agent SNCB')).toBeUndefined()
  })
})

describe('regroupements', () => {
  test('chemins de fer réunis, titres avec complément exclus', () => {
    expect(regroupementDe('Agent SNCF')?.titre).toBe('Cheminot')
    expect(regroupementDe('employé au chemin der fer')?.titre).toBe('Cheminot')
    expect(regroupementDe('Avoué de Waulsort et de Hastière')).toBeUndefined()
  })

  test('domestique, employé et postier ne se confondent pas', () => {
    expect(regroupementDe('employé de maison')?.titre).toBe('Domestique')
    expect(regroupementDe('employée des postes')?.titre).toBe('Postier')
    expect(regroupementDe('employé communal')?.titre).toBe('Employé')
    expect(regroupementDe('facteur d’orgues')).toBeUndefined()
  })
})
