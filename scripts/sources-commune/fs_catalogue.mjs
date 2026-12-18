// Films d'une commune au catalogue FamilySearch (registres paroissiaux et état civil), par la session du Chrome de travail.
//   node fs_catalogue.mjs SORTIE.json COMMUNE [COMMUNE…]   → {commune: [{sujet, item, titre, auteur, dgs, contenu}]}
// « contenu » décrit le film livre par livre (« Bk. 150 Dopen 1662-1686 -- … »). Nom de lieu du catalogue : Cadier en Keer,
// Valkenburg-Houthem, Hooge en Lage Mierde… ; « Houthem » seul renvoie au Houthem belge (filtrer l'auteur).
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
const { chromium } = createRequire(new URL('../../package.json', import.meta.url))('playwright-core')
const nav = await chromium.connectOverCDP('http://127.0.0.1:9333')
const ctx = nav.contexts()[0]
const [sortie, ...communes] = process.argv.slice(2)
const pause = ms => new Promise(ok => setTimeout(ok, ms))
const get = async u => { const r = await ctx.request.get(u, { headers: { accept: 'application/json' } }); return r.ok() ? r.json() : { erreur: r.status() } }
const out = {}
for (const c of communes) {
  out[c] = []
  for (const sujet of ['Church records', 'Civil registration']) {
    const j = await get(`https://www.familysearch.org/service/search/catalog/v3/search?count=100&offset=0&m.defaultFacets=on&m.queryRequireDefault=on&q.place=${encodeURIComponent(c)}&q.place.exact=on&q.subject=${encodeURIComponent(sujet)}`)
    await pause(1500)
    for (const h of j.searchHits ?? []) {
      const m = h.metadataHit.metadata, id = m.identifier.value.split('/').pop(), titre = m.title?.[0]?.value
      if (!id.startsWith('koha:') || /index/i.test(titre)) continue
      const it = await get(`https://www.familysearch.org/service/search/catalog/item/${id}`)
      await pause(1500)
      const auteur = [].concat(it.source?.author ?? []).map(a => a.fullname).join(' ; ')
      for (const f of [].concat(it.source?.film_note ?? []))
        if (f.digital_film_no) out[c].push({ sujet, item: id, titre, auteur, dgs: f.digital_film_no.padStart(9, '0'), contenu: f.text })
    }
  }
  console.log(c, out[c].length, 'films')
}
writeFileSync(sortie, JSON.stringify(out, null, 1))
process.exit(0)
