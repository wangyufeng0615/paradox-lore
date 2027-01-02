import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { BUILD } from '../worker/build-info.js'
import worker from '../worker/index.js'
import { bucketOf, entryKey, fnv } from '../web/src/shared.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DIST_DIR = path.join(ROOT, 'dist')
const SHELL_HTML = `<!DOCTYPE html><html lang="zh-Hans"><head><meta charset="utf-8" /><title>Shell</title>${BUILD.map.sheetTag}</head><body><header id="top"></header><main id="page" class="page"></main>${BUILD.map.appTag}</body></html>`

function makeEnv() {
  const routes = new Map()
  routes.set('/shell.html', new Response(SHELL_HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }))
  routes.set(`${BUILD.data}/portal/ck3.json`, Response.json({ counts: BUILD.games.ck3.counts, featured: {} }))
  routes.set(`${BUILD.data}/community.json`, Response.json([
    {
      id: 'schimotzki', name: 'Schimotzki', url: 'https://github.com/Schimotzki',
      platform: { en: 'GitHub', zh: 'GitHub' }, avatar: '/avatars/community/schimotzki.webp',
      monogram: 'SC', games: ['v3'], mods: ['3845677160'],
      items: [{ game: 'v3', mod_id: '3845677160', version: '1.9.1', en: '51 fixes', zh: '51 项勘误', entry_count: 51, featured_entries: [], list_link: { game: 'v3', kind: 'company' } }],
    },
  ]))

  // CK3 Karl (Charlemagne) with title alias
  const ckBucket = bucketOf('ck3', 'character')
  const ckKey = entryKey('ck3', 'character', '6392')
  const ckH = fnv(ckKey)
  const ckM = String(ckH % BUILD.metaShards[`ck3:${ckBucket}`]).padStart(3, '0')
  const ckTEn = String(ckH % BUILD.txShards[`ck3:en:${ckBucket}`]).padStart(3, '0')
  routes.set(`${BUILD.data}/m/ck3/${ckBucket}/${ckM}.json`, Response.json({
    [ckKey]: {
      mod: '3846107142', k: 'character',
      n: { en: 'Karl', zh: '卡尔·加洛林' },
      ta: { en: 'Charlemagne', zh: '查理曼' },
      c: { en: ['Carolingian'], zh: ['加洛林'] }, f: [], r: [],
    },
  }))
  routes.set(`${BUILD.data}/tx/ck3/en/${ckBucket}/${ckTEn}.json`, Response.json({
    [ckKey]: ['Karl', 'King of the Franks, better known as Charlemagne.', null],
  }))

  // EU5 Event Delacroix
  const evKey = entryKey('eu5', 'event', 'mhe_figures.1116')
  const evH = fnv(evKey)
  const evM = String(evH % BUILD.metaShards['eu5:event']).padStart(3, '0')
  const evTEn = String(evH % BUILD.txShards['eu5:en:event']).padStart(3, '0')
  routes.set(`${BUILD.data}/m/eu5/${bucketOf('eu5', 'event')}/${evM}.json`, Response.json({
    [evKey]: {
      mod: '3864936534', k: 'event',
      n: { en: 'Delacroix and Liberty', zh: '德拉克洛瓦与自由女神' },
      art: 'xf_1116_delacroix_liberty',
      c: { en: ['1830'], zh: ['1830'] }, f: [], r: [],
    },
  }))
  routes.set(`${BUILD.data}/tx/eu5/en/${bucketOf('eu5', 'event')}/${evTEn}.json`, Response.json({
    [evKey]: ['Delacroix and Liberty', 'July 1830 in Paris.', { h: 'July Revolution.', o: [['Louvre', 1]], a: 'Delacroix, 1830' }],
  }))

  return {
    ASSETS: {
      async fetch(req) {
        const p = new URL(req.url).pathname
        const hit = routes.get(p)
        return hit ? hit.clone() : new Response('Not Found', { status: 404 })
      },
    },
  }
}

function extractLd(html) {
  const m = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)
  assert.ok(m, 'missing JSON-LD script')
  return JSON.parse(m[1])
}

test('root /?q=... 302 redirect preserves search query string across negotiated languages', async () => {
  globalThis.caches = { default: { match: async () => undefined, put: async () => {} } }
  const env = makeEnv()

  const rEn = await worker.fetch(new Request('https://lore.wangyufeng.org/?q=Charlemagne', { headers: { 'Accept-Language': 'en-US,en;q=0.9' } }), env, { waitUntil() {} })
  assert.equal(rEn.status, 302)
  assert.equal(rEn.headers.get('Location'), '/en/?q=Charlemagne')

  const rZh = await worker.fetch(new Request('https://lore.wangyufeng.org/?q=%E6%9F%A5%E7%90%86%E6%9B%BC', { headers: { 'Accept-Language': 'zh-CN,zh;q=0.9' } }), env, { waitUntil() {} })
  assert.equal(rZh.status, 302)
  assert.equal(rZh.headers.get('Location'), '/zh/?q=%E6%9F%A5%E7%90%86%E6%9B%BC')

  const rBare = await worker.fetch(new Request('https://lore.wangyufeng.org/', { headers: { 'Accept-Language': 'en-US' } }), env, { waitUntil() {} })
  assert.equal(rBare.status, 302)
  assert.equal(rBare.headers.get('Location'), '/en/')
})

test('cross-branch synergy: community OG routing, entry title alias + CTA + OG + JSON-LD, portal OG + SoftwareApplication', async () => {
  const cacheStore = new Map()
  globalThis.caches = {
    default: {
      match: async (req) => cacheStore.get(req.url)?.clone(),
      put: async (req, res) => { cacheStore.set(req.url, res.clone()) },
    },
  }
  const env = makeEnv()

  // 1. Community page OG routing (ZH -> site-zh.jpg, non-ZH -> site-en.jpg) & ?game= cache isolation
  for (const [lang, expectedOg] of [
    ['zh', 'https://lore.wangyufeng.org/og/site-zh.jpg'],
    ['en', 'https://lore.wangyufeng.org/og/site-en.jpg'],
    ['fr', 'https://lore.wangyufeng.org/og/site-en.jpg'],
    ['ja', 'https://lore.wangyufeng.org/og/site-en.jpg'],
  ]) {
    const r = await worker.fetch(new Request(`https://lore.wangyufeng.org/${lang}/community`), env, { waitUntil() {} })
    assert.equal(r.status, 200)
    const html = await r.text()
    assert.ok(html.includes(`<meta property="og:image" content="${expectedOg}" />`), `community ${lang} OG mismatch`)
    assert.ok(html.includes('data-cw-init="all"'))
  }
  const rFiltered = await worker.fetch(new Request('https://lore.wangyufeng.org/zh/community?game=ck3'), env, { waitUntil() {} })
  assert.ok((await rFiltered.text()).includes('data-cw-init="ck3"'))
  const rBaseAgain = await worker.fetch(new Request('https://lore.wangyufeng.org/zh/community'), env, { waitUntil() {} })
  assert.ok((await rBaseAgain.text()).includes('data-cw-init="all"'), 'base /zh/community must not be poisoned by ?game=ck3')

  // 2. CK3 Karl (Charlemagne): title alias + art-head Steam CTA + per-game OG + JSON-LD (image + alternateName + dateModified)
  const rKarl = await worker.fetch(new Request('https://lore.wangyufeng.org/en/ck3/character/6392'), env, { waitUntil() {} })
  assert.equal(rKarl.status, 200)
  const karlHtml = await rKarl.text()
  assert.ok(karlHtml.includes('<title>Karl (Charlemagne) - '), 'title missing Charlemagne alias')
  assert.ok(karlHtml.includes('class="steam-cta" href="https://steamcommunity.com/sharedfiles/filedetails/?id=3846107142"'))
  assert.ok(karlHtml.includes('<meta property="og:image" content="https://lore.wangyufeng.org/og/ck3-en.jpg" />'))
  const karlLd = extractLd(karlHtml)
  const artNode = karlLd['@graph'].find((n) => n['@type'] === 'Article')
  assert.equal(artNode.image, 'https://lore.wangyufeng.org/og/ck3-en.jpg')
  assert.equal(artNode.alternateName, 'Charlemagne')
  assert.ok(/^\d{4}-\d{2}-\d{2}/.test(artNode.dateModified || ''), `missing ISO dateModified: ${artNode.dateModified}`)

  // 3. EU5 Event: 1200x630 JPEG OG + JSON-LD image array [webp, jpg] + dateModified + preload
  const rEv = await worker.fetch(new Request('https://lore.wangyufeng.org/en/eu5/event/mhe_figures.1116'), env, { waitUntil() {} })
  assert.equal(rEv.status, 200)
  const evHtml = await rEv.text()
  assert.ok(evHtml.includes('<meta property="og:image" content="https://lore.wangyufeng.org/og/eu5-events-en.jpg" />'))
  const evLd = extractLd(evHtml)
  const evNode = evLd['@graph'].find((n) => n['@type'] === 'Article')
  assert.ok(Array.isArray(evNode.image) && evNode.image.length === 2, 'event JSON-LD image should contain [webp, ogJpg]')
  assert.ok(evNode.image[0].endsWith('/art/xf_1116_delacroix_liberty.webp'))
  assert.equal(evNode.image[1], 'https://lore.wangyufeng.org/og/eu5-events-en.jpg')

  // 4. CK3 Portal: per-game OG image wired into buildPortalJsonLd + SoftwareApplication nodes
  const rPortal = await worker.fetch(new Request('https://lore.wangyufeng.org/en/ck3/'), env, { waitUntil() {} })
  assert.equal(rPortal.status, 200)
  const portalHtml = await rPortal.text()
  assert.ok(portalHtml.includes('<meta property="og:image" content="https://lore.wangyufeng.org/og/ck3-en.jpg" />'))
  const portalLd = extractLd(portalHtml)
  const colNode = portalLd['@graph'].find((n) => n['@type'] === 'CollectionPage')
  assert.equal(colNode.image, 'https://lore.wangyufeng.org/og/ck3-en.jpg')
  const appNodes = portalLd['@graph'].filter((n) => n['@type'] === 'SoftwareApplication')
  assert.ok(appNodes.length >= 3, `expected >= 3 CK3 SoftwareApplication nodes, got ${appNodes.length}`)
})

test('built dist/ preserves all OG cards, community avatars, _headers rules, and CF file limit', () => {
  if (!fs.existsSync(DIST_DIR)) return
  const ogDir = path.join(DIST_DIR, 'og')
  const avDir = path.join(DIST_DIR, 'avatars', 'community')
  assert.ok(fs.existsSync(path.join(DIST_DIR, 'og.jpg')), 'dist/og.jpg missing')
  assert.equal(fs.readdirSync(ogDir).filter((f) => f.endsWith('.jpg')).length, 16, 'expected 16 dist/og/*.jpg files')
  assert.equal(fs.readdirSync(avDir).filter((f) => f.endsWith('.webp')).length, 16, 'expected 16 dist/avatars/community/*.webp files')

  const headersTxt = fs.readFileSync(path.join(DIST_DIR, '_headers'), 'utf8')
  assert.ok(headersTxt.includes('/og/*'), 'dist/_headers missing /og/*')
  assert.ok(headersTxt.includes('/avatars/*'), 'dist/_headers missing /avatars/*')

  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]))
  const totalFiles = walk(DIST_DIR).length
  assert.ok(totalFiles < 20000, `dist/ file count ${totalFiles} exceeds CF Workers 20,000 limit`)
})
