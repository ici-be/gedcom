// Complète l'événement Baptême d'une fiche Geneanet existante : jour et mois (l'année doit être déjà la même) et lien de l'acte en source.
//   node gn_completer.mjs LISTE.json [--valider]
// LISTE.json : [{ prenom, nom, oc, dmy: [j,m,a], src }]   Ne touche à rien d'autre ; s'arrête si l'année, le lieu ou la source diffèrent de ce qui est attendu.
import { createRequire } from 'node:module'
const require = createRequire(new URL('../../package.json', import.meta.url))
const { chromium } = require('playwright-core')
import { readFileSync } from 'node:fs'
const [liste, ...o] = process.argv.slice(2)
const nav = await chromium.connectOverCDP('http://127.0.0.1:9333')
const p = await nav.contexts()[0].newPage()
const lire = () => p.evaluate(() => { const el = document.querySelector('[ng-model^="person."]'); const sc = window.angular.element(el).scope(); return JSON.parse(JSON.stringify(sc.person.pevents, (k, x) => (k.startsWith('$$') || k === '$root' || k === '$parent' ? undefined : x))) })
for (const it of JSON.parse(readFileSync(liste, 'utf8'))) {
  try {
    await p.goto(`https://gw.geneanet.org/bveyckemans_w?lang=fr&p=${encodeURIComponent(it.prenom.toLowerCase()).replace(/%20/g, "+")}&n=${encodeURIComponent(it.nom.toLowerCase())}&oc=${it.oc}`, { waitUntil: 'domcontentloaded', timeout: 60000 })
    await p.waitForSelector('#menu-edition', { timeout: 20000 })
    await p.evaluate(() => document.getElementById('edition-edit-person').click())
    const modal = p.locator('.reveal-modal:visible').first()
    await modal.locator('select[name*="event_type"]').first().waitFor({ timeout: 15000 })
    await p.waitForTimeout(800)
    const ev = await lire()
    const i = ev.findIndex(e => e.pevent_type === 1)
    const e = ev[i]
    if (i < 0 || e.date?.dmy?.year !== it.dmy[2] || e.date.dmy.day || e.date.dmy.month || e.src) { console.log(it.prenom, it.dmy.join('/'), 'arrêt : baptême attendu (année seule, sans source) absent :', JSON.stringify(e && { d: e.date?.dmy, src: e.src, place: e.place })); continue }
    const ligne = (s) => modal.locator(s + ':visible').nth(i)
    await ligne('input[name*="pevent_date_conv_d"]').fill(String(it.dmy[0]))
    await ligne('input[name*="pevent_date_conv_m"]').fill(String(it.dmy[1]))
    await ligne('input[name*="[pevent_src]"]').fill(it.src)
    await p.waitForTimeout(400)
    const ap = (await lire())[i]
    const bon = ap.date.dmy.day === it.dmy[0] && ap.date.dmy.month === it.dmy[1] && ap.date.dmy.year === it.dmy[2] && ap.src === it.src && ap.place === e.place && ap.pevent_type === 1
    if (!bon) { console.log(it.prenom, 'arrêt : formulaire différent du prévu', JSON.stringify(ap.date.dmy), ap.src); continue }
    if (!o.includes('--valider')) { console.log(it.prenom, it.dmy.join('/'), 'essai prêt (lieu :', e.place + ')'); continue }
    await Promise.all([p.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => null), modal.getByRole('button', { name: 'Valider', exact: true }).or(modal.locator('input[type=submit][value="Valider"]')).first().click()])
    await p.waitForTimeout(2000)
    await p.goto(`https://gw.geneanet.org/bveyckemans?lang=fr&p=${encodeURIComponent(it.prenom.toLowerCase()).replace(/%20/g, "+")}&n=${encodeURIComponent(it.nom.toLowerCase())}&oc=${it.oc}&type=fiche`, { waitUntil: 'domcontentloaded' })
    const t = await p.evaluate(() => document.querySelector('#perso, #content, main')?.innerText.replace(/\s+/g, ' ') ?? '')
    console.log(it.prenom, it.dmy.join('/'), /Baptis[ée]e? le/.test(t.slice(0, 400)) && t.includes(it.src) ? 'complété' : 'à vérifier : ' + t.slice(0, 160))
  } catch (err) { console.log(it.prenom, 'erreur', String(err).slice(0, 200)) }
}
await p.close(); process.exit(0)
