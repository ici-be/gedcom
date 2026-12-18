// Passe en « Décédé(e) » une fiche Geneanet (seul ce champ change, contrôlé avant enregistrement).
//   node gn_statut.mjs PRENOM NOM OC [--valider]
import { createRequire } from 'node:module'
const require = createRequire(new URL('../../package.json', import.meta.url))
const { chromium } = require('playwright-core')
const [pn, nn, oc, ...o] = process.argv.slice(2)
const nav = await chromium.connectOverCDP('http://127.0.0.1:9333')
const p = await nav.contexts()[0].newPage()
await p.goto(`https://gw.geneanet.org/bveyckemans_w?lang=fr&p=${encodeURIComponent(pn)}&n=${encodeURIComponent(nn)}&oc=${oc}`, { waitUntil: 'domcontentloaded' })
await p.waitForSelector('#menu-edition', { timeout: 20000 })
await p.evaluate(() => document.getElementById('edition-edit-person').click())
const modal = p.locator('.reveal-modal:visible').first()
await modal.locator('select[name*="alive_big"]').first().waitFor({ timeout: 15000 })
await p.waitForTimeout(800)
const lire = () => p.evaluate(() => { const el = document.querySelector('[ng-model^="person."]'); const sc = window.angular.element(el).scope(); return JSON.parse(JSON.stringify(sc.person, (k, x) => (k.startsWith('$$') || k === '$root' || k === '$parent' ? undefined : x))) })
const avant = await lire()
console.log('avant : death_type', avant.death_type, '|', avant.firstname, avant.lastname)
await modal.locator('select[name*="alive_big"]').first().selectOption('number:1')
await p.waitForTimeout(500)
const apres = await lire()
const copie = JSON.parse(JSON.stringify(avant)); copie.death_type = 1
const mêmes = JSON.stringify(copie.pevents.filter(x => x.date?.dmy?.year || x.place || x.src)) === JSON.stringify(apres.pevents.filter(x => x.date?.dmy?.year || x.place || x.src)) && apres.firstname === avant.firstname && apres.lastname === avant.lastname && apres.death_type === 1
console.log('après : death_type', apres.death_type, '| rien d’autre ne change :', mêmes)
if (mêmes && o.includes('--valider')) {
  await Promise.all([p.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => null), modal.getByRole('button', { name: 'Valider', exact: true }).or(modal.locator('input[type=submit][value="Valider"]')).first().click()])
  await p.waitForTimeout(2000)
  await p.goto(`https://gw.geneanet.org/bveyckemans?lang=fr&p=${encodeURIComponent(pn)}&n=${encodeURIComponent(nn)}&oc=${oc}&type=fiche`, { waitUntil: 'domcontentloaded' })
  console.log((await p.evaluate(() => (document.querySelector('#perso, #content, main') ?? document.body).innerText.replace(/\s+/g, ' '))).slice(0, 300))
}
await p.close(); process.exit(0)
