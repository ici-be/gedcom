// Ajoute des frères et sœurs à des fiches Geneanet par l'éditeur en ligne (« Ajouter un frère / une sœur » sur la fiche de la cible).
//   node gn_ajouter.mjs DOSSIER LISTE.json [--valider] [n1,n2,…]
// LISTE.json : [{ n, sosa, prenom, nom, sexe: 0|1, dmy: [j,m,a], lieu, src, oc }]  (oc = numéro de la fiche de la cible, DOSSIER/gn_etat.json)
// Contrôles : la fiche de la cible doit citer ses parents ; son « Frères et sœurs » ne doit pas déjà contenir ce prénom à cette année
// (relu avant chaque ajout) ; le formulaire n'est rempli que des champs prévus ; après enregistrement, la fiche de la cible doit
// lister le nouveau frère ou la nouvelle sœur et la fiche de celui-ci citer le lien. Journal : DOSSIER/gn_journal.jsonl.
// Sans --valider : remplit le formulaire et s'arrête sans enregistrer. Statut : « Décédé(e) » ; événement : Baptême.
import { createRequire } from 'node:module'
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
const require = createRequire(new URL('../../package.json', import.meta.url))
const { chromium } = require('playwright-core')
const [dossier, liste, ...opts] = process.argv.slice(2)
const valider = opts.includes('--valider')
const choisis = (opts.find(o => /^\d/.test(o)) ?? '').split(',').filter(Boolean).map(Number)
const items = JSON.parse(readFileSync(liste, 'utf8'))
const JOURNAL = `${dossier}/gn_journal.jsonl`
const faits = new Set(existsSync(JOURNAL) ? readFileSync(JOURNAL, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)).filter(j => j.etat === 'posé' || j.etat === 'déjà').map(j => j.n) : [])
const norm = (s) => (s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/œ/g, 'oe').toLowerCase()
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
const nav = await chromium.connectOverCDP('http://127.0.0.1:9333')
const p = await nav.contexts()[0].newPage()
p.on('dialog', d => d.dismiss().catch(() => {}))
const cibles = Object.fromEntries(JSON.parse(readFileSync(`${dossier}/cibles.json`, 'utf8')).map(c => [c.sosa, c]))
const prenomGW = (s) => (s.match(/"([^"]+)"/)?.[1] ?? s).toLowerCase()
const cleGW = (s) => s.replace(/['’]/g, ' ').replace(/\s+/g, ' ').trim()
const urlC = (c, oc, w) => `https://gw.geneanet.org/bveyckemans${w ? '_w' : ''}?lang=fr&p=${encodeURIComponent(cleGW(prenomGW(c.qui.prenom)))}&n=${encodeURIComponent(cleGW(c.qui.nom.toLowerCase()))}&oc=${oc}${w ? '' : '&type=fiche'}`
const texte = async (u) => { await p.goto(u, { waitUntil: 'domcontentloaded', timeout: 60000 }); return p.evaluate(() => (document.querySelector('#perso, #content, main') ?? document.body).innerText.replace(/\s+/g, ' ')) }
const bilan = { posé: [], déjà: [], essai: [], arrêt: [] }
const note = (it, etat, motif = '') => { bilan[etat].push(it.n); console.log(it.n, it.sosa, it.prenom, it.dmy.join('/'), etat, motif); if (etat !== 'essai') appendFileSync(JOURNAL, JSON.stringify({ n: it.n, sosa: it.sosa, prenom: it.prenom, dmy: it.dmy, etat, motif, src: it.src, t: new Date().toISOString() }) + '\n') }
for (const it of items) {
  if (faits.has(it.n) || (choisis.length && !choisis.includes(it.n))) continue
  const c = cibles[it.sosa]
  try {
    const t = norm(await texte(urlC(c, it.oc, false)))
    if (!t.includes(norm(c.pere.nom)) || !t.includes(String(c.naissance.annee))) { note(it, 'arrêt', 'fiche de la cible non reconnue'); continue }
    const fr = (t.match(/freres et soeurs (.*?)(?: sources | arbre genealogique| evenements | notes |$)/) ?? [])[1] ?? ''
    const deja = fr.includes(`${norm(it.prenom)} ${norm(it.nom)} ${it.dmy[2]}`)
    if (deja) { note(it, 'déjà', 'déjà dans les frères et sœurs de la fiche'); continue }
    await p.goto(urlC(c, it.oc, true), { waitUntil: 'domcontentloaded', timeout: 60000 })
    await p.waitForSelector('#menu-edition', { timeout: 20000 })
    await p.evaluate(() => document.getElementById('edition-add-sibling').click())
    const modal = p.locator('.reveal-modal.open, .reveal-modal:visible').filter({ hasText: 'frère/soeur' }).first()
    await modal.waitFor({ timeout: 15000 })
    await p.waitForTimeout(800)
    const f = (s) => modal.locator(s + ':visible').first()
    await f('input[name$="[lastname]"]').fill(it.nom)
    await f('input[name$="[firstname]"]').fill(it.prenom)
    await f(`input[name$="[sexline][sex]"][value="${it.sexe}"]`).check()
    await f('select[name*="alive_big"]').selectOption('number:1')
    await f('select[name*="event_type"]').selectOption('number:1')
    if (it.dmy[0] != null) await f('input[name*="pevent_date_conv_d"]').fill(String(it.dmy[0]))
    if (it.dmy[1] != null) await f('input[name*="pevent_date_conv_m"]').fill(String(it.dmy[1]))
    await f('input[name*="pevent_date_conv_y"]').fill(String(it.dmy[2]))
    await f('input[name*="[pevent_place]"]').fill(it.lieu)
    await f('input[name*="[pevent_src]"]').fill(it.src)
    await p.waitForTimeout(500)
    const m = await p.evaluate(() => { const el = document.querySelector('[ng-model^="person."]'); const sc = window.angular.element(el).scope(); const net = (v) => JSON.parse(JSON.stringify(v, (k, x) => (k.startsWith('$$') || k === '$root' || k === '$parent' ? undefined : x))); return net(sc.person) })
    const e0 = m.pevents?.[0]
    const bon = m.lastname === it.nom && m.firstname === it.prenom && m.death_type === 1 && String(m.sex) === String(it.sexe) && e0?.pevent_type === 1 && e0.date?.dmy?.day === (it.dmy[0] ?? null) && e0.date.dmy.month === (it.dmy[1] ?? null) && e0.date.dmy.year === it.dmy[2] && e0.place === it.lieu && e0.src === it.src && m.pevents.slice(1).every(x => !x.date?.dmy?.year && !x.date?.dmy?.month && !x.date?.dmy?.day && !x.place && !x.src && !x.note && !(x.witnesses?.length))
    if (!bon) { note(it, 'arrêt', 'formulaire différent du prévu : ' + JSON.stringify({ nom: m.lastname === it.nom, pre: m.firstname === it.prenom, sex: String(m.sex) === String(it.sexe), type: e0?.pevent_type, d: e0?.date?.dmy, place: e0?.place === it.lieu, src: e0?.src === it.src, extra: JSON.stringify(m.pevents.slice(1)) })); continue }
    if (!valider) { note(it, 'essai', 'formulaire prêt'); continue }
    await Promise.all([p.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => null), modal.getByRole('button', { name: 'Valider', exact: true }).or(modal.locator('input[type=submit][value="Valider"]')).first().click()])
    // Prénom et nom déjà portés dans l'arbre : Geneanet propose de relier l'existant ou d'enregistrer un nouvel individu (c'est le cas ici : un frère n'est pas l'homonyme existant)
    const nouveau = p.getByText('Nouvel Individu', { exact: true }).first()
    if (await nouveau.isVisible({ timeout: 4000 }).catch(() => false)) {
      await nouveau.click()
      await Promise.all([p.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => null), p.getByRole('button', { name: 'Créer cet individu' }).or(p.getByText('Créer cet individu', { exact: true })).first().click()])
      await p.waitForTimeout(2000)
    }
    let ok = false
    for (let k = 0; k < 4 && !ok; k++) {
      if (k) await p.waitForTimeout(2000)
      const t2 = norm(await texte(urlC(c, it.oc, false)))
      ok = (t2.match(/freres et soeurs (.*?)(?: sources | arbre genealogique| evenements | notes |$)/)?.[1] ?? '').includes(`${norm(it.prenom)} ${norm(it.nom)} ${it.dmy[2]}`)
    }
    note(it, ok ? 'posé' : 'arrêt', ok ? '' : 'absent(e) de la fiche après enregistrement ; page : ' + (await p.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 300))))
  } catch (err) { note(it, 'arrêt', 'erreur : ' + String(err).slice(0, 200)) }
}
console.log('BILAN', Object.entries(bilan).map(([k, v]) => `${k} ${v.length}${k === 'arrêt' && v.length ? ' ' + JSON.stringify(v) : ''}`).join(' | '))
await p.close(); process.exit(0)
