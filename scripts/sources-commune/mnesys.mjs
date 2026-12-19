// Archives départementales sur la plateforme « search/form + visualizer » (Meuse, Nièvre ; le Nord, lui, a adn.py sans navigateur),
// par le Chrome de travail (port 9333). Les appels sont faits par un fetch DANS une page du site (autorisé par Bruno le 19/12/2026,
// comme pour ad08.mjs et ad18.mjs) : ces sites renvoient 403 aux requêtes sans navigateur.
//   node mnesys.mjs SITE registres D COMMUNE   registres de la commune (titre, période, nombre d'images) → D/mn_registres.json
//   node mnesys.mjs SITE liste D ARK           images du registre → D/mn/ARK/liste.json et D/fs_film_SITE-ARK.json
//   node mnesys.mjs SITE extrait D ARK IMAGE [LARGEUR] [REGION]
//        télécharge l'image IMAGE (1 = première), réduite à LARGEUR (1200 par défaut), REGION full ou pct:x,y,l,h
//        → D/mn/ARK/img/… ; affiche son chemin, puis le lien à citer (https://SITE/ark:/NAAN/ARK/UUID).
// SITE : meuse | nievre. COMMUNE en majuscules sans accent, tirets conservés (MONTIERS-SUR-SAULX).
// Les sites protégés par un contrôle anti-robot à geste humain (Allier, Meurthe-et-Moselle) ne sont pas pris en charge.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
const require = createRequire(new URL('../../package.json', import.meta.url))
const { chromium } = require('playwright-core')

const SITES = {
  meuse: { base: 'https://archives.meuse.fr', naan: 52669, form: '32239fba-c3ac-416c-b0f7-889cfa87214a' },
  nievre: { base: 'https://archives.nievre.fr', naan: 60877, form: '9430efb3-399f-4de3-a3e7-004e232d8601' },
}
const [siteKey, cmd, D, ...r] = process.argv.slice(2)
const S = SITES[siteKey]
if (!S) { console.error('SITE : meuse | nievre'); process.exit(1) }
const nav = await chromium.connectOverCDP('http://127.0.0.1:9333')
const ctx = nav.contexts()[0]
const pause = (ms) => new Promise(ok => setTimeout(ok, ms))

let pageSite
async function get(u, binaire = false) {
  if (!u.startsWith('http')) u = S.base + u
  if (!pageSite || pageSite.isClosed()) {
    pageSite = ctx.pages().find(p => p.url().startsWith(S.base + '/'))
    if (!pageSite) { pageSite = await ctx.newPage(); await pageSite.goto(S.base + '/', { waitUntil: 'domcontentloaded', timeout: 90000 }); await pause(2500) }
  }
  const x = await pageSite.evaluate(async ([u]) => {
    const x = await fetch(u, { credentials: 'include' })
    const b = new Uint8Array(await x.arrayBuffer()); let s = ''
    for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768))
    return { status: x.status, b64: btoa(s) }
  }, [u])
  const buf = Buffer.from(x.b64, 'base64')
  return { status: x.status, buf, text: buf.toString('utf8') }
}

// fenêtre d'images : liste pour start=0, dictionnaire indexé ensuite, message texte si la borne dépasse le dernier média
async function fenetre(ark, n, pas) {
  const x = await get(`/visualizer/api?arkName=${ark}&start=${n}&end=${n + pas - 1}&group=0`)
  if (x.status !== 200) return null
  let j; try { j = JSON.parse(x.text) } catch { return null }
  if (j && !Array.isArray(j) && typeof j === 'object') j = Object.keys(j).sort((a, b) => a - b).map(k => j[k])
  return Array.isArray(j) && j.length ? j : null
}
async function images(ark) {
  const out = []
  for (;;) {
    let j = null
    for (const pas of [100, 50, 20, 10, 5, 2, 1]) { j = await fenetre(ark, out.length, pas); if (j) break }
    if (!j) break
    out.push(...j)
  }
  return out
}

if (cmd === 'registres') {
  const commune = r[0].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
  const out = [], vus = new Set()
  for (let page = 1; page < 15; page++) {
    const q = `formUuid=${S.form}&mode=table&0-controlledAccessGeographicName%5B0%5D=${encodeURIComponent(commune)}&sort=date_asc&resultsPerPage=80&page=${page}`
    const t = (await get(`/search/results?${q}`)).text
    let neuf = 0
    for (const bloc of t.split('class="result record"').slice(1)) {
      const m = /href="[^"]*\/ark:\/\d+\/([a-z0-9]+)"\s+title="Voir la notice complète : ([^"]+)"/.exec(bloc)
      const k = /(\d+) medias/.exec(bloc)
      if (m && !vus.has(m[1])) { vus.add(m[1]); neuf++; out.push({ ark: m[1], titre: m[2].replace(/&#039;/g, "'").replace(/&amp;/g, '&'), images: k ? +k[1] : null }) }
    }
    if (!neuf) break
    await pause(500)
  }
  for (const o of out) { // période de la première image (le titre ne la donne pas toujours)
    const j = await fenetre(o.ark, 0, 1)
    o.periode = j?.[0]?.record?.period?.boundaries ?? null
    await pause(300)
  }
  mkdirSync(D, { recursive: true })
  writeFileSync(`${D}/mn_registres.json`, JSON.stringify(out, null, 1))
  for (const o of out) console.log(o.ark, o.titre, o.periode ? o.periode.map(x => x?.slice(0, 4)).join('-') : '', o.images)
  console.log(out.length, 'registres')
} else if (cmd === 'liste') {
  const ark = r[0], imgs = await images(ark)
  mkdirSync(`${D}/mn/${ark}`, { recursive: true })
  writeFileSync(`${D}/mn/${ark}/liste.json`, JSON.stringify(imgs))
  const titre = imgs[0]?.record?.title?.[0] ?? ''
  writeFileSync(`${D}/fs_film_${siteKey}-${ark}.json`, JSON.stringify({ dgs: `${siteKey}-${ark}`, titre, arks: imgs.map(x => x.url), iiif: imgs.map(x => x.location?.original) }))
  console.log(`${siteKey}-${ark}`, imgs.length, 'images', titre)
} else if (cmd === 'extrait') {
  const [ark, i, largeur = '1200', region = 'full'] = r
  const liste = JSON.parse(readFileSync(`${D}/mn/${ark}/liste.json`, 'utf8'))
  const x = liste[+i - 1]
  mkdirSync(`${D}/mn/${ark}/img`, { recursive: true })
  const src = `${D}/mn/${ark}/img/${String(i).padStart(3, '0')}.jpg`
  if (!existsSync(src)) { const b = await get(x.location.original); writeFileSync(src, b.buf); await pause(700) }
  const out = `${D}/mn/${ark}/img/${String(i).padStart(3, '0')}_${largeur}_${region.replace(':', '').replace(/,/g, '-')}.jpg`
  const py = `import sys
from PIL import Image
src,out,larg,region=sys.argv[1:5]
im=Image.open(src)
if region.startswith('pct:'):
    a,b,c,d=map(float,region[4:].split(','))
    W,H=im.size
    im=im.crop((int(W*a/100),int(H*b/100),int(W*(a+c)/100),int(H*(b+d)/100)))
larg=int(larg)
if im.width>larg: im=im.resize((larg,int(im.height*larg/im.width)))
im.convert('RGB').save(out,quality=85)`
  const p = spawnSync('python3', ['-I', '-c', py, src, out, largeur, region], { encoding: 'utf8' })
  if (p.status !== 0) { console.error(p.stderr); process.exit(1) }
  console.log(out)
  console.log(x.url, `(${i}/${liste.length})`)
}
process.exit(0)
