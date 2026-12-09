// Registres des Archives départementales de la Haute-Marne (recherche.archives.haute-marne.fr, plateforme Bach) par le
// Chrome de travail (port 9333) : le site est derrière Anubis (preuve de travail), que le navigateur franchit seul ; les
// images (JPEG pleine page) se téléchargent ensuite par la session du navigateur.
//   node ad52.mjs registres D Commune   registres de la collection départementale (1 E) → D/ad52_registres.json
//   node ad52.mjs liste D ID            images du registre ID (ex. 1E0490_001) → D/fs_film_ad52-ID.json (format des films FS :
//                                       { dgs: "ad52-ID", titre, arks: [lien permanent de chaque image], iiif: [adresse JPEG] })
//   node ad52.mjs extrait D ID IMAGE [LARGEUR] [REGION]
//        télécharge l'image IMAGE (1 = première) du registre ID, réduite à LARGEUR (1200 par défaut), REGION full ou
//        pct:x,y,l,h → D/ad52/ID_IMAGE_….jpg ; affiche son chemin, puis le lien permanent de l'image (à mettre dans src).
// ID = cote sans espaces ni barre : « 1 E 490/1 » → 1E0490_001 (fichiers AD52_1E0490_001_01_NNNN.jpg).
// Le lien permanent (« Copier l'adresse de l'image » de la visionneuse) est …/viewer/series/E/1E/AD52_1E0490_001_01/?img=AD52_1E0490_001_01_0100.jpg
// Une pause de 0,7 s suit chaque téléchargement.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
const require = createRequire(new URL('../../package.json', import.meta.url))
const { chromium } = require('playwright-core')

const [cmd, D, ...r] = process.argv.slice(2)
const nav = await chromium.connectOverCDP('http://127.0.0.1:9333')
const ctx = nav.contexts()[0]
const pause = (ms) => new Promise(ok => setTimeout(ok, ms))
const SITE = 'https://recherche.archives.haute-marne.fr'
const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

// « 1 E 490/1 » → { id: '1E0490_001', serie: 'E/1E', code: 'AD52_1E0490_001_01' }
function depuisCote(cote) {
  const m = /^(\d+) ([A-Z]) (\d+)\/(\d+)/.exec(cote.trim())
  if (!m) throw new Error(`cote illisible : ${cote}`)
  const id = `${m[1]}${m[2]}${m[3].padStart(4, '0')}_${m[4].padStart(3, '0')}`
  return { id, serie: `${m[2]}/${m[1]}${m[2]}`, code: `AD52_${id}_01` }
}
const idVersCode = (id) => { const m = /^(\d+)([A-Z])\d{4}_/.exec(id); return { serie: `${m[2]}/${m[1]}${m[2]}`, code: `AD52_${id}_01` } }
const urlImage = (id, n) => { const { serie, code } = idVersCode(id); return `${SITE}/viewer/show/full/${serie}/${code}/${code}_${String(n).padStart(4, '0')}.jpg` }
const lien = (id, n) => { const { serie, code } = idVersCode(id); return `${SITE}/viewer/series/${serie}/${code}/?img=${code}_${String(n).padStart(4, '0')}.jpg` }

// ouvre une page du site (franchit Anubis) ; renvoie la page ouverte
async function ouvrir(url, attendre) {
  const p = await ctx.newPage()
  await p.goto(url, { waitUntil: 'commit', timeout: 45000 }).catch(() => {})
  if (attendre) await p.waitForSelector(attendre, { timeout: 90000 })
  return p
}

async function nbImages(id) {
  const { serie, code } = idVersCode(id)
  const p = await ouvrir(`${SITE}/viewer/series/${serie}/${code}/`, 'input[type=number][max]')
  const n = Number(await p.$eval('input[type=number][max]', i => i.max))
  await p.close()
  return n
}

async function liste(id) {
  const f = `${D}/fs_film_ad52-${id}.json`
  if (existsSync(f)) return JSON.parse(readFileSync(f, 'utf8'))
  const regs = existsSync(`${D}/ad52_registres.json`) ? JSON.parse(readFileSync(`${D}/ad52_registres.json`, 'utf8')) : []
  const titre = regs.find(x => x.id === id)?.intitule ?? ''
  const n = await nbImages(id)
  if (!(n > 0)) throw new Error(`registre ${id} : nombre d'images introuvable`)
  const out = { dgs: `ad52-${id}`, titre, arks: [], iiif: [] }
  for (let k = 1; k <= n; k++) { out.arks.push(lien(id, k)); out.iiif.push(urlImage(id, k)) }
  writeFileSync(f, JSON.stringify(out))
  return out
}

if (cmd === 'registres') {
  const commune = norm(r.join(' '))
  const p = await ouvrir(`${SITE}/document/FRAD052_00000001E`, 'text=AGEVILLE')
  // l'inventaire tient sur une page : un titre de commune en majuscules, puis ses registres
  const lignes = await p.evaluate(() => document.body.innerText.split('\n').map(s => s.trim()).filter(s => s && s !== '•'))
  const urls = await p.$$eval('a.display_doc', a => a.map(x => [x.innerText.replace(/\s+/g, ' ').trim(), x.href]))
  await p.close()
  const debut = lignes.findIndex((s, i) => i > 40 && s === s.toUpperCase() && norm(s) === commune && /1 E \d+\/1$/.test(lignes[i + 1] ?? ''))
  if (debut < 0) throw new Error(`commune « ${r.join(' ')} » absente de la collection départementale`)
  const regs = []
  for (let i = debut + 1; i < lignes.length && /1 E \d+\/\d+$/.test(lignes[i]); i++) {
    const cote = /(\d+ [A-Z] \d+\/\d+)$/.exec(lignes[i])[1]
    const { id } = depuisCote(cote)
    regs.push({ id, intitule: lignes[i], cote, annees: /(\d{4}|an [IVXL]+)-(\d{4}|an [IVXL]+)/.exec(lignes[i])?.[0] ?? '', fiche: urls.find(u => u[0].includes(cote))?.[1] ?? '' })
  }
  writeFileSync(`${D}/ad52_registres.json`, JSON.stringify(regs, null, 1))
  for (const x of regs) console.log(x.id, x.intitule)
  console.log(regs.length, 'registres')
} else if (cmd === 'liste') {
  const f = await liste(r[0])
  console.log(f.dgs, f.arks.length, 'images', f.titre)
} else if (cmd === 'extrait') {
  const [id, im, largeur = '1200', region = 'full'] = r
  const f = await liste(id)
  const k = Number(im) - 1
  if (!(k >= 0 && k < f.arks.length)) throw new Error(`image ${im} hors du registre (${f.arks.length} images)`)
  mkdirSync(`${D}/ad52`, { recursive: true })
  const nom = `${D}/ad52/${id}_${im}`
  const sortie = `${nom}_${largeur}_${region.replace(/[^0-9a-z]+/gi, '-')}.jpg`
  if (!existsSync(sortie)) {
    if (!existsSync(`${nom}_orig.jpg`)) {
      const x = await ctx.request.get(f.iiif[k])
      const corps = x.ok() ? await x.body() : null
      if (!corps || corps[0] !== 0xff || corps[1] !== 0xd8) throw new Error(`image ${im} : HTTP ${x.status()}, pas un JPEG`)
      writeFileSync(`${nom}_orig.jpg`, corps)
      await pause(700)
    }
    const m = /^pct:([\d.]+),([\d.]+),([\d.]+),([\d.]+)$/.exec(region)
    if (m) {
      const [w, h] = execFileSync('magick', ['identify', '-format', '%w %h', `${nom}_orig.jpg`]).toString().split(' ').map(Number)
      const [x0, y0, lw, lh] = [m[1] * w / 100, m[2] * h / 100, m[3] * w / 100, m[4] * h / 100].map(Math.round)
      execFileSync('magick', [`${nom}_orig.jpg`, '-crop', `${lw}x${lh}+${x0}+${y0}`, '+repage', '-resize', `${largeur}x`, '-quality', '85', sortie])
    } else {
      execFileSync('magick', [`${nom}_orig.jpg`, '-resize', `${largeur}x>`, '-quality', '85', sortie])
    }
  }
  console.log(sortie)
  console.log(f.arks[k])
} else {
  console.log('commandes : registres, liste, extrait')
}
process.exit(0)
