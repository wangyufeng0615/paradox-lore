import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { BUILD } from '../worker/build-info.js'
import worker, {
  eu5EventArtRel,
  eu5EventCoverStem,
  eventOgImage,
  listOgImage,
  steamWorkshopUrl,
} from '../worker/index.js'
import { LANGS, bucketOf, entryKey, fnv, ui } from '../web/src/shared.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const EU5_EVENT_WORKSHOP_URL = 'https://steamcommunity.com/sharedfiles/filedetails/?id=3864936534'

const SHELL_HTML = `<!DOCTYPE html><html lang="zh-Hans"><head><meta charset="utf-8" /><title>Shell</title>${BUILD.map.sheetTag}</head><body><header id="top"></header><main id="page" class="page"></main>${BUILD.map.appTag}</body></html>`

function makeMockEnv() {
  const sampleId = 'mhe_figures.1116'
  const key = entryKey('eu5', 'event', sampleId)
  const h = fnv(key)
  const mShardNum = String(h % BUILD.metaShards['eu5:event']).padStart(3, '0')
  const tShardEn = String(h % BUILD.txShards['eu5:en:event']).padStart(3, '0')
  const tShardZh = String(h % BUILD.txShards['eu5:zh:event']).padStart(3, '0')

  const locId = 'paris'
  const locKey = entryKey('eu5', 'location', locId)
  const locH = fnv(locKey)
  const locMNum = String(locH % BUILD.metaShards['eu5:location']).padStart(3, '0')
  const locTEn = String(locH % BUILD.txShards['eu5:en:location']).padStart(3, '0')

  const metaShard = {
    [key]: {
      mod: '3864936534',
      k: 'event',
      n: { en: 'Delacroix and Liberty Leading the People', zh: '德拉克洛瓦与《自由引导人民》' },
      c: { en: ['Historical Figures', '1830'], zh: ['历史名人', '1830'] },
      art: 'xf_1116_delacroix_liberty',
      art_url: 'https://commons.wikimedia.org/wiki/File:Eug%C3%A8ne_Delacroix_-_Le_28_Juillet._La_Libert%C3%A9_guidant_le_peuple.jpg',
      f: [['region_pack', null, 'Historical Figures', '历史名人']],
      r: [],
    },
  }
  const txEn = {
    [key]: [
      'Delacroix and Liberty Leading the People',
      'Barricades rise across Paris in July 1830 as Delacroix paints the revolutionary tricolor aloft.',
      {
        h: 'Painted in autumn 1830 to commemorate the July Revolution in France.',
        o: [['Commission the canvas for the Louvre', 1], ['Keep the work in private quarters', 0]],
        a: 'Artwork: Liberty Leading the People, Eugène Delacroix, 1830',
      },
    ],
  }
  const txZh = {
    [key]: [
      '德拉克洛瓦与《自由引导人民》',
      '1830年七月巴黎街垒再起，德拉克洛瓦挥毫画下高举三色旗的自由女神。',
      {
        h: '画作完成于1830年秋，纪念法国七月革命。',
        o: [['将画作收入卢浮宫', 1], ['秘藏宫廷画室', 0]],
        a: '画作：《自由引导人民》，欧仁·德拉克洛瓦（1830）',
      },
    ],
  }

  const locMeta = {
    [locKey]: {
      mod: '3830305546',
      k: 'location',
      n: { en: 'Paris', zh: '巴黎' },
      c: { en: ['France'], zh: ['法兰西'] },
      f: [],
      r: [],
    },
  }
  const locTx = {
    [locKey]: ['Paris', 'Capital on the Seine.', null],
  }

  const routes = new Map([
    ['/shell.html', new Response(SHELL_HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })],
    [`${BUILD.data}/list/eu5/event.en.html`, new Response('<ul class="cols"><li><a href="/en/eu5/event/mhe_figures.1116">Delacroix</a></li></ul>')],
    [`${BUILD.data}/list/eu5/event.zh.html`, new Response('<ul class="cols"><li><a href="/zh/eu5/event/mhe_figures.1116">德拉克洛瓦</a></li></ul>')],
    [`${BUILD.data}/list/eu5/location.en.html`, new Response('<ul class="cols"><li><a href="/en/eu5/location/paris">Paris</a></li></ul>')],
    [`${BUILD.data}/m/eu5/${bucketOf('eu5', 'event')}/${mShardNum}.json`, Response.json(metaShard)],
    [`${BUILD.data}/tx/eu5/en/${bucketOf('eu5', 'event')}/${tShardEn}.json`, Response.json(txEn)],
    [`${BUILD.data}/tx/eu5/zh/${bucketOf('eu5', 'event')}/${tShardZh}.json`, Response.json(txZh)],
    [`${BUILD.data}/m/eu5/${bucketOf('eu5', 'location')}/${locMNum}.json`, Response.json(locMeta)],
    [`${BUILD.data}/tx/eu5/en/${bucketOf('eu5', 'location')}/${locTEn}.json`, Response.json(locTx)],
  ])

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

test('all 11 UI languages provide concise Steam subscribe CTA copy', () => {
  assert.equal(ui('zh').subscribeSteam, 'Steam 订阅 Mod')
  assert.equal(ui('en').subscribeSteam, 'Subscribe on Steam')
  assert.equal(steamWorkshopUrl('3864936534'), EU5_EVENT_WORKSHOP_URL)
  for (const l of LANGS) {
    const label = ui(l.code).subscribeSteam
    assert.ok(label && label.length >= 6 && label.length <= 32, `unexpected subscribeSteam for ${l.code}: ${label}`)
    assert.ok(/Steam/i.test(label), `subscribeSteam for ${l.code} should mention Steam`)
  }
})

test('EU5 event list page renders localized Steam Workshop CTA and 1200x630 JPEG event OG/Twitter Card', async () => {
  globalThis.caches = { default: { match: async () => undefined, put: async () => {} } }
  const env = makeMockEnv()

  for (const [lang, expectedLabel, expectedOgUrl] of [
    ['en', 'Subscribe on Steam', 'https://lore.wangyufeng.org/og/eu5-events-en.jpg'],
    ['zh', 'Steam 订阅 Mod', 'https://lore.wangyufeng.org/og/eu5-events-zh.jpg'],
  ]) {
    const res = await worker.fetch(new Request(`https://lore.wangyufeng.org/${lang}/eu5/list/event`), env, { waitUntil() {} })
    assert.equal(res.status, 200)
    const body = await res.text()

    // Compact Steam Workshop subscribe button in list header
    assert.ok(body.includes('<div class="list-head">'), `missing .list-head in ${lang}`)
    assert.ok(body.includes(`class="steam-cta" href="${EU5_EVENT_WORKSHOP_URL}"`), `missing Steam CTA link in ${lang}`)
    assert.ok(body.includes(`<span>${expectedLabel}</span>`), `missing localized Steam CTA label in ${lang}`)

    // Open Graph & Twitter Card tags pointing to 1200x630 JPEG EU5 events social card (WeChat/QQ/Discord/X compatible)
    assert.ok(body.includes(`<meta property="og:image" content="${expectedOgUrl}" />`), `missing event card og:image in ${lang}`)
    assert.ok(body.includes('<meta property="og:image:type" content="image/jpeg" />'), `missing og:image:type in ${lang}`)
    assert.ok(body.includes('<meta property="og:image:width" content="1200" />'), `missing og:image:width in ${lang}`)
    assert.ok(body.includes('<meta property="og:image:height" content="630" />'), `missing og:image:height in ${lang}`)
    assert.ok(body.includes('<meta name="twitter:card" content="summary_large_image" />'), `missing twitter:card in ${lang}`)
    assert.ok(body.includes(`<meta name="twitter:image" content="${expectedOgUrl}" />`), `missing twitter:image in ${lang}`)
    assert.ok(body.includes('<meta name="twitter:image:alt" content="'), `missing twitter:image:alt in ${lang}`)
    assert.ok(body.includes(`"image":"${expectedOgUrl}"`), `missing JSON-LD CollectionPage image in ${lang}`)

    // Fragment soft navigation also includes the Steam CTA header
    const frag = await worker.fetch(new Request(`https://lore.wangyufeng.org/${lang}/eu5/list/event?frag=1`), env, { waitUntil() {} })
    assert.equal(frag.status, 200)
    const fragData = await frag.json()
    assert.ok(fragData.html.includes(`class="steam-cta" href="${EU5_EVENT_WORKSHOP_URL}"`), `frag missing Steam CTA in ${lang}`)
    assert.ok(fragData.html.includes(`<span>${expectedLabel}</span>`), `frag missing localized CTA label in ${lang}`)
  }
})

test('EU5 single event page renders localized Steam Workshop CTA, 1200x630 JPEG OG Card, and WebP artwork preload', async () => {
  globalThis.caches = { default: { match: async () => undefined, put: async () => {} } }
  const env = makeMockEnv()
  const expectedArtUrl = `https://lore.wangyufeng.org${BUILD.data}/art/xf_1116_delacroix_liberty.webp`

  for (const [lang, expectedLabel, expectedOgUrl] of [
    ['en', 'Subscribe on Steam', 'https://lore.wangyufeng.org/og/eu5-events-en.jpg'],
    ['zh', 'Steam 订阅 Mod', 'https://lore.wangyufeng.org/og/eu5-events-zh.jpg'],
  ]) {
    const res = await worker.fetch(new Request(`https://lore.wangyufeng.org/${lang}/eu5/event/mhe_figures.1116`), env, { waitUntil() {} })
    assert.equal(res.status, 200)
    const body = await res.text()

    // Compact Steam Workshop subscribe button in article header
    assert.ok(body.includes(`class="steam-cta" href="${EU5_EVENT_WORKSHOP_URL}"`), `missing Steam CTA link on event page (${lang})`)
    assert.ok(body.includes(`<span>${expectedLabel}</span>`), `missing localized Steam CTA label on event page (${lang})`)

    // Open Graph & Twitter Card tags pointing to 1200x630 JPEG event social card, while JSON-LD & preload keep unique WebP painting
    assert.ok(body.includes(`<meta property="og:title" content="`), `missing og:title (${lang})`)
    assert.ok(body.includes(`<meta property="og:description" content="`), `missing og:description (${lang})`)
    assert.ok(body.includes(`<meta property="og:image" content="${expectedOgUrl}" />`), `missing event og:image (${lang})`)
    assert.ok(body.includes('<meta property="og:image:type" content="image/jpeg" />'), `missing event og:image:type (${lang})`)
    assert.ok(body.includes('<meta property="og:image:width" content="1200" />'), `missing event og:image:width (${lang})`)
    assert.ok(body.includes('<meta property="og:image:height" content="630" />'), `missing event og:image:height (${lang})`)
    assert.ok(body.includes('<meta name="twitter:card" content="summary_large_image" />'), `missing event twitter:card (${lang})`)
    assert.ok(body.includes(`<meta name="twitter:image" content="${expectedOgUrl}" />`), `missing event twitter:image (${lang})`)
    assert.ok(body.includes(expectedArtUrl), `JSON-LD missing event museum artwork URL (${lang})`)
    assert.ok(body.includes(`<link rel="preload" as="image" href="${BUILD.data}/art/xf_1116_delacroix_liberty.webp" fetchpriority="high" />`), `missing artwork preload (${lang})`)
  }
})

test('non-event EU5 list and detail pages link to their own Workshop mod CTA and EU5 game OG card', async () => {
  globalThis.caches = { default: { match: async () => undefined, put: async () => {} } }
  const env = makeMockEnv()
  const EU5_TILE_WORKSHOP_URL = 'https://steamcommunity.com/sharedfiles/filedetails/?id=3830305546'

  const locList = await worker.fetch(new Request('https://lore.wangyufeng.org/en/eu5/list/location'), env, { waitUntil() {} })
  assert.equal(locList.status, 200)
  const listHtml = await locList.text()
  assert.ok(listHtml.includes(`class="steam-cta" href="${EU5_TILE_WORKSHOP_URL}"`))
  assert.ok(!listHtml.includes(`class="steam-cta" href="${EU5_EVENT_WORKSHOP_URL}"`))
  assert.ok(listHtml.includes('<meta property="og:image" content="https://lore.wangyufeng.org/og/eu5-en.jpg" />'))
  assert.ok(listHtml.includes('<meta property="og:image:type" content="image/jpeg" />'))

  const locPage = await worker.fetch(new Request('https://lore.wangyufeng.org/en/eu5/location/paris'), env, { waitUntil() {} })
  assert.equal(locPage.status, 200)
  const pageHtml = await locPage.text()
  assert.ok(pageHtml.includes(`class="steam-cta" href="${EU5_TILE_WORKSHOP_URL}"`))
  assert.ok(!pageHtml.includes(`class="steam-cta" href="${EU5_EVENT_WORKSHOP_URL}"`))
  assert.ok(pageHtml.includes('<meta property="og:image" content="https://lore.wangyufeng.org/og/eu5-en.jpg" />'))

  // Helper checks
  assert.equal(listOgImage('eu5', 'location', 'en')?.url, 'https://lore.wangyufeng.org/og/eu5-en.jpg')
  assert.equal(eventOgImage({ meta: {}, name: 'No Art Event' }, 'eu5', 'event', 'en')?.url, 'https://lore.wangyufeng.org/og/eu5-events-en.jpg')
})

test('built EU5 event shards have 100% WebP artwork coverage and valid list cover artwork', () => {
  const shardDir = path.join(ROOT, 'web', 'public', 'data', 'm', 'eu5', 'event')
  const artDir = path.join(ROOT, 'web', 'public', 'data', 'art')
  if (!fs.existsSync(shardDir) || !fs.existsSync(artDir)) return

  const webpFiles = new Set(fs.readdirSync(artDir).filter((f) => f.endsWith('.webp')).map((f) => f.slice(0, -5)))
  assert.ok(webpFiles.has(eu5EventCoverStem()), `EU5 event list cover artwork missing: ${eu5EventCoverStem()}.webp`)

  let totalEvents = 0
  const uniqueArtStems = new Set()
  const artByKey = new Map()
  for (const fn of fs.readdirSync(shardDir).filter((f) => f.endsWith('.json'))) {
    const shard = JSON.parse(fs.readFileSync(path.join(shardDir, fn), 'utf8'))
    for (const [key, meta] of Object.entries(shard)) {
      totalEvents++
      assert.ok(meta.art, `${key} missing meta.art`)
      assert.ok(webpFiles.has(meta.art), `${key} references missing WebP: ${meta.art}.webp`)
      uniqueArtStems.add(meta.art)
      artByKey.set(key, meta.art)
    }
  }
  assert.ok(totalEvents >= 2518, `expected at least 2518 EU5 events, found ${totalEvents}`)
  assert.ok(uniqueArtStems.size >= 2000, `expected >= 2000 distinct EU5 event artworks, found ${uniqueArtStems.size}`)
  assert.equal(artByKey.get('event:mhe_cities.1001'), 'constantinople_bosphorus')
  assert.equal(artByKey.get('event:mhe_figures.1116'), 'xf_1116_delacroix_liberty')
})

test('Legacy EU5 event URLs with he_* prefix permanently redirect (301) to mhe_* including .md and query string', async () => {
  globalThis.caches = { default: { match: async () => undefined, put: async () => {} } }
  const env = makeMockEnv()
  const cases = [
    ['/zh/eu5/event/he_figures.1116', '/zh/eu5/event/mhe_figures.1116'],
    ['/en/eu5/event/he_figures.1116.md', '/en/eu5/event/mhe_figures.1116.md'],
    ['/fr/eu5/event/he_cities.1001?ref=old', '/fr/eu5/event/mhe_cities.1001?ref=old'],
    ['/zh/event/he_figures.1116', '/zh/eu5/event/mhe_figures.1116'],
    ['/en/event/he_figures.1116.md?src=bot', '/en/eu5/event/mhe_figures.1116.md?src=bot'],
  ]
  for (const [reqPath, expectedLocation] of cases) {
    const res = await worker.fetch(new Request(`https://lore.wangyufeng.org${reqPath}`), env, { waitUntil() {} })
    assert.equal(res.status, 301, `expected 301 for ${reqPath}`)
    assert.equal(res.headers.get('Location'), expectedLocation, `unexpected Location for ${reqPath}`)
  }
})
