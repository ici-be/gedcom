// Cherche dans l'index nominatif de FamilySearch tous les baptêmes/naissances dont les parents sont ceux d'une cible
// (père + mère, sans prénom d'enfant), par la session du Chrome de travail (port 9333). Aucun modèle de langage.
//   node chercher.mjs DOSSIER [sosa1,sosa2,…]
// Lit DOSSIER/cibles.json, ajoute à DOSSIER/fs_fratrie.jsonl une ligne par cible : { sosa, q, cands }
// (les cibles déjà présentes sont sautées). Deux requêtes par cible : avec le lieu (commune), puis sans lieu.
// Une requête toutes les ~4 s ; pause croissante en cas de 429.
import { createRequire } from 'node:module'
import { readFileSync, appendFileSync, existsSync } from 'node:fs'
const require = createRequire(new URL('../../package.json', import.meta.url))
const { chromium } = require('playwright-core')

const [dossier, liste] = process.argv.slice(2)
const cibles = JSON.parse(readFileSync(`${dossier}/cibles.json`, 'utf8'))
const sortie = `${dossier}/fs_fratrie.jsonl`
const faits = new Set(existsSync(sortie) ? readFileSync(sortie, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l).sosa) : [])
const choisis = liste ? new Set(liste.split(',').map(Number)) : null
const propre = (s) => (s && !/\?\?/.test(s)) ? s : null

function requete(c, avecLieu) {
  const q = new URLSearchParams({ count: '100' })
  const set = (k, v) => { if (propre(v)) q.set(k, v) }
  set('q.fatherGivenName', c.pere.prenom); set('q.fatherSurname', c.pere.nom)
  set('q.motherGivenName', c.mere.prenom); set('q.motherSurname', c.mere.nom)
  q.set('q.birthLikeDate.from', String(c.fenetre[0])); q.set('q.birthLikeDate.to', String(c.fenetre[1]))
  if (avecLieu && c.commune) q.set('q.birthLikePlace', c.commune)
  return q.toString()
}

const nav = await chromium.connectOverCDP('http://127.0.0.1:9333')
const ctx = nav.contexts()[0]
let p = ctx.pages().find(x => x.url().includes('familysearch.org'))
if (!p) { p = await ctx.newPage(); await p.goto('https://www.familysearch.org/fr/search/', { waitUntil: 'domcontentloaded', timeout: 60000 }) }

async function interroger(q) {
  let r, pause = 60000
  for (let essai = 0; essai < 5; essai++) {
    r = await p.evaluate(async (q) => {
      const t = (document.cookie.match(/fssessionid=([^;]+)/) || [])[1]
      const x = await fetch('https://www.familysearch.org/service/search/hr/v2/personas?' + q, { headers: { accept: 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) } })
      if (x.status !== 200) return { erreur: x.status }
      const d = await x.json()
      return {
        total: d.results,
        cands: (d.entries || []).map(en => {
          const g = en.content.gedcomx
          const sd = g.sourceDescriptions || []
          const img = sd.find(s => /DigitalArtifact/.test(s.resourceType))?.about?.match(/3:1:[A-Z0-9-]+/)?.[0] ?? null
          const fiche = sd.find(s => /Record/.test(s.resourceType))?.about?.match(/1:2:[A-Z0-9-]+/)?.[0] ?? null
          const coll = sd.find(s => /Collection/.test(s.resourceType))?.titles?.[0]?.value ?? ''
          const pr = g.persons.find(x => x.principal) ?? g.persons[0]
          const dates = (f) => [...new Set([f.date?.formal, ...(f.date?.fields ?? []).flatMap(x => x.values.map(v => v.resource))].filter(v => /^\+\d{4}-\d\d-\d\d$/.test(v ?? '')).map(v => v.slice(1)))]
          return {
            img, fiche, coll, nom: pr.display?.name,
            faits: (pr.facts || []).map(f => [f.type.split('/').pop(), f.date?.original ?? '', dates(f), f.place?.original ?? '']),
            proches: g.persons.filter(x => x !== pr).map(x => [x.display?.role, x.display?.name]),
          }
        }),
      }
    }, q)
    if (r.erreur !== 429) break
    console.log('trop de requêtes, pause', pause / 1000, 's'); await new Promise(ok => setTimeout(ok, pause)); pause *= 2
  }
  return r
}

let n0 = 0
for (const c of cibles) {
  if (faits.has(c.sosa) || (choisis && !choisis.has(c.sosa))) continue
  if (!propre(c.pere.nom) && !propre(c.mere.nom)) continue
  const ligne = { sosa: c.sosa, requetes: [] }
  for (const avecLieu of [true, false]) {
    const q = requete(c, avecLieu)
    const r = await interroger(q)
    if (r.erreur) { console.log(c.sosa, 'erreur', r.erreur); if ([401, 403, 429].includes(r.erreur)) process.exit(1); continue }
    ligne.requetes.push({ q, lieu: avecLieu, total: r.total, cands: r.cands })
    await new Promise(ok => setTimeout(ok, 4000))
  }
  appendFileSync(sortie, JSON.stringify(ligne) + '\n')
  n0++
  console.log('Sosa', c.sosa, ligne.requetes.map(r => `${r.cands.length}/${r.total}`).join(' '))
}
console.log('cibles :', n0)
process.exit(0)
