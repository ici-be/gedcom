// État en ligne (Geneanet) de la fratrie de chaque cible : fiche de la cible (nom, année, parents) et liste « Frères et sœurs » affichée.
//   node gn_etat.mjs DOSSIER sosa1,sosa2,…   → DOSSIER/gn_etat.json  { sosa: { oc, url, freres: [texte], parents } }
// Lecture seule. Chrome de travail (port 9333) connecté à Geneanet, arbre bveyckemans.
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
const require = createRequire(new URL('../../package.json', import.meta.url))
const { chromium } = require('playwright-core')
const [dossier, liste] = process.argv.slice(2)
const cibles = Object.fromEntries(JSON.parse(readFileSync(`${dossier}/cibles.json`, 'utf8')).map(c => [c.sosa, c]))
const norm = (s) => (s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const prenomGW = (s) => (s.match(/"([^"]+)"/)?.[1] ?? s).toLowerCase()
const cleGW = (s) => s.replace(/['’]/g, ' ').replace(/\s+/g, ' ').trim()
const nav = await chromium.connectOverCDP('http://127.0.0.1:9333')
const p = await nav.contexts()[0].newPage()
await p.goto('https://gw.geneanet.org/bveyckemans_w?lang=fr', { waitUntil: 'domcontentloaded' })
const out = {}
for (const s of liste.split(',').map(Number)) {
  const c = cibles[s]
  out[s] = { cible: `${c.qui.prenom} ${c.qui.nom}`, annee: c.naissance.annee, trouve: null }
  let manques = 0
  for (let oc = 0; oc < 12 && manques < 3; oc++) {
    const url = `https://gw.geneanet.org/bveyckemans?lang=fr&p=${encodeURIComponent(cleGW(prenomGW(c.qui.prenom)))}&n=${encodeURIComponent(cleGW(c.qui.nom.toLowerCase()))}&oc=${oc}&type=fiche`
    await p.goto(url, { waitUntil: 'domcontentloaded' })
    const t = await p.evaluate(() => (document.querySelector('#perso, #content, main') ?? document.body).innerText.replace(/\s+/g, ' '))
    if (/n'a pas été trouvée/.test(t)) { manques++; continue }
    manques = 0
    const n = norm(t)
    if (n.includes(String(c.naissance.annee)) && n.includes(norm(c.pere.nom)) && n.includes(norm(c.mere.nom || 'xxxx'))) {
      const m = t.match(/Frères et sœurs (.*?)(?: Mariée?| Marié| Arbre généalogique| Union|$)/)
      out[s] = { ...out[s], trouve: oc, url, parents: t.match(/Parents (.{0,120}?) (?:Frères|Union|Arbre)/)?.[1], freres: m?.[1] ?? '(aucun)', extrait: t.slice(0, 260) }
      break
    }
  }
  console.log(s, out[s].cible, 'oc', out[s].trouve, '|', out[s].freres ?? '', '|', out[s].parents ?? '')
}
writeFileSync(`${dossier}/gn_etat.json`, JSON.stringify(out, null, 1))
await p.close(); process.exit(0)
