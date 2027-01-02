import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { BUILD } from '../worker/build-info.js'
import worker, {
  articleMarkdown,
  ck3EventCoverStem,
  eventArtRel,
  eventOgImage,
  listOgImage,
  steamWorkshopUrl,
} from '../worker/index.js'
import { CK3_EVENTS_MOD_ID, GAME_LANGS, GAMES, MODS, bucketOf, entryKey, fnv, modKinds } from '../web/src/shared.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const CK3_EVENT_WORKSHOP_URL = `https://steamcommunity.com/sharedfiles/filedetails/?id=${CK3_EVENTS_MOD_ID}`

const SHELL_HTML = `<!DOCTYPE html><html lang="zh-Hans"><head><meta charset="utf-8" /><title>Shell</title>${BUILD.map.sheetTag}</head><body><header id="top"></header><main id="page" class="page"></main>${BUILD.map.appTag}</body></html>`

function makeMockEnv() {
  const sampleId = 'ck3he_travel.0001'
  const key = entryKey('ck3', 'event', sampleId)
  const h = fnv(key)
  const mCount = BUILD.metaShards['ck3:event'] || 16
  const tCountEn = BUILD.txShards['ck3:en:event'] || 16
  const tCountZh = BUILD.txShards['ck3:zh:event'] || 16
  const mShardNum = String(h % mCount).padStart(3, '0')
  const tShardEn = String(h % tCountEn).padStart(3, '0')
  const tShardZh = String(h % tCountZh).padStart(3, '0')

  const metaShard = {
    [key]: {
      mod: CK3_EVENTS_MOD_ID,
      k: 'event',
      n: { en: 'Ink and Bells on the Left Bank', zh: '塞纳左岸的墨香与钟声' },
      c: { en: ['Western Europe', '1180–1453'], zh: ['西欧', '1180–1453'] },
      art: 'ck3_m1_paris',
      art_url: 'https://commons.wikimedia.org/wiki/File:Les_Tr%C3%A8s_Riches_Heures_du_duc_de_Berry_juin.jpg',
      f: [
        ['region_pack', null, 'Western Europe', '西欧'],
        ['era', null, '1180–1453', '1180–1453'],
        ['event_type', null, 'Travel Chronicle', '巡游见闻'],
      ],
      r: [
        ['titles', [['ck3/county/c_ile_de_france', 'Paris', '巴黎']]],
      ],
    },
  }
  const txEn = {
    [key]: [
      'Ink and Bells on the Left Bank',
      'Crossing the Seine into ⟪county:c_ile_de_france|Paris⟫, my retinue hears stonemasons chiseling cathedral buttresses.',
      {
        h: 'From the twelfth century onward, medieval Paris combined Gothic cathedral building with its Left Bank university.',
        o: [
          ['Browse the bridge bookstalls', 0, 'Fresh gall-ink smells of sleepless nights and sharp disputations.'],
          ['Listen to the Left Bank debates', 0, 'A crisp retort cuts through the mud louder than a gatehouse horn.'],
        ],
        a: 'Les Tres Riches Heures du Duc de Berry: June · Limbourg Brothers · c. 1412-1416 · Musee Conde, Chantilly',
      },
    ],
  }
  const txZh = {
    [key]: [
      '塞纳左岸的墨香与钟声',
      '我的车队刚渡过塞纳河踏入⟪county:c_ile_de_france|巴黎⟫，石匠凿击飞扶壁的脆响便与拉丁辩经声交织而来。',
      {
        h: '十二至十五世纪的巴黎以圣母院哥特营建与巴黎大学左岸讲堂闻名欧洲。',
        o: [
          ['驻足书摊，细览新抄羊皮卷', 0, '刚晾干的铁胆墨水气息里，藏着整座学府的雄辩。'],
          ['缓辔穿行左岸，听学子辩论', 0, '几句犀利反驳随风飘来，比城门号角更显锋芒。'],
        ],
        a: '《贝里公爵的豪华时祷书·六月（西岱岛）》 · 林堡兄弟 · 约1412至1416年 · 尚蒂伊孔代博物馆',
      },
    ],
  }

  const routes = new Map([
    ['/shell.html', new Response(SHELL_HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })],
    [`${BUILD.data}/portal/ck3.json`, Response.json({ counts: { hegemony: 4, event: 1260, county: 3538 }, featured: { event: [['ck3he_travel.0001', 'Ink and Bells on the Left Bank', '塞纳左岸的墨香与钟声']] } })],
    [`${BUILD.data}/list/ck3/event.en.html`, new Response('<ul class="cols"><li><a href="/en/ck3/event/ck3he_travel.0001">Ink and Bells on the Left Bank</a></li></ul>')],
    [`${BUILD.data}/list/ck3/event.zh.html`, new Response('<ul class="cols"><li><a href="/zh/ck3/event/ck3he_travel.0001">塞纳左岸的墨香与钟声</a></li></ul>')],
    [`${BUILD.data}/m/ck3/${bucketOf('ck3', 'event')}/${mShardNum}.json`, Response.json(metaShard)],
    [`${BUILD.data}/tx/ck3/en/${bucketOf('ck3', 'event')}/${tShardEn}.json`, Response.json(txEn)],
    [`${BUILD.data}/tx/ck3/zh/${bucketOf('ck3', 'event')}/${tShardZh}.json`, Response.json(txZh)],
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

test('CK3 More Historical Events metadata is wired cleanly across shared.js and worker helpers', () => {
  assert.equal(CK3_EVENTS_MOD_ID, '3865758641')
  assert.equal(steamWorkshopUrl(CK3_EVENTS_MOD_ID), CK3_EVENT_WORKSHOP_URL)
  assert.ok(GAMES.ck3.mods.includes(CK3_EVENTS_MOD_ID))
  assert.ok(GAMES.ck3.kinds.includes('event'))
  assert.equal(GAMES.ck3.kinds[0], 'hegemony')
  assert.deepEqual(modKinds(CK3_EVENTS_MOD_ID), ['event'])
  assert.ok(!modKinds('3846107142').includes('event'))
  assert.equal(MODS[CK3_EVENTS_MOD_ID].repo, 'ck3-historical-echoes')
  assert.equal(GAME_LANGS.ck3.length, 9)
  assert.equal(bucketOf('ck3', 'event'), 'event')
})

test('CK3 portal lists both CK3 Descriptions Expanded and CK3 More Historical Events', async () => {
  globalThis.caches = { default: { match: async () => undefined, put: async () => {} } }
  const env = makeMockEnv()
  const res = await worker.fetch(new Request('https://lore.wangyufeng.org/en/ck3/'), env, { waitUntil() {} })
  assert.equal(res.status, 200)
  const html = await res.text()
  assert.ok(html.includes('3846107142'), 'CK3 portal includes Descriptions Expanded')
  assert.ok(html.includes(CK3_EVENTS_MOD_ID), 'CK3 portal includes More Historical Events')
  assert.ok(html.includes('/en/ck3/list/event'), 'CK3 portal links to event list')
})

test('CK3 event list and detail pages render Steam CTA, 1200x630 JPEG OG card, plaque, and option flavor epilogues', async () => {
  if (!BUILD.games.ck3.counts.event) return
  globalThis.caches = { default: { match: async () => undefined, put: async () => {} } }
  const env = makeMockEnv()

  for (const [lang, expectedLabel, expectedOgUrl] of [
    ['en', 'Subscribe on Steam', 'https://lore.wangyufeng.org/og/ck3-events-en.jpg'],
    ['zh', 'Steam 订阅 Mod', 'https://lore.wangyufeng.org/og/ck3-events-zh.jpg'],
  ]) {
    const listRes = await worker.fetch(new Request(`https://lore.wangyufeng.org/${lang}/ck3/list/event`), env, { waitUntil() {} })
    assert.equal(listRes.status, 200)
    const listHtml = await listRes.text()
    assert.ok(listHtml.includes(`class="steam-cta" href="${CK3_EVENT_WORKSHOP_URL}"`), `CK3 list missing Steam CTA (${lang})`)
    assert.ok(listHtml.includes(`<span>${expectedLabel}</span>`), `CK3 list missing localized CTA label (${lang})`)
    assert.ok(listHtml.includes(`<meta property="og:image" content="${expectedOgUrl}" />`), `CK3 list missing cover og:image (${lang})`)
    assert.ok(listHtml.includes('<meta property="og:image:type" content="image/jpeg" />'), `CK3 list missing JPEG og:image:type (${lang})`)

    const artRes = await worker.fetch(new Request(`https://lore.wangyufeng.org/${lang}/ck3/event/ck3he_travel.0001`), env, { waitUntil() {} })
    assert.equal(artRes.status, 200)
    const artHtml = await artRes.text()
    assert.ok(artHtml.includes(`class="steam-cta" href="${CK3_EVENT_WORKSHOP_URL}"`), `CK3 event missing Steam CTA (${lang})`)
    assert.ok(artHtml.includes(`<meta property="og:image" content="${expectedOgUrl}" />`), `CK3 event missing JPEG og:image (${lang})`)
    assert.ok(artHtml.includes(`${BUILD.data}/art/ck3_m1_paris.webp`), `CK3 event missing WebP artwork (${lang})`)
    assert.ok(artHtml.includes('class="ev-opt-flv"'), `CK3 event missing option hover flavor (${lang})`)
    assert.ok(artHtml.includes(`/${lang}/ck3/county/c_ile_de_france`), `CK3 event missing internal title link (${lang})`)
  }

  assert.equal(listOgImage('ck3', 'event', 'en')?.url, 'https://lore.wangyufeng.org/og/ck3-events-en.jpg')
  assert.equal(eventOgImage({ meta: {}, name: 'No Art' }, 'ck3', 'event', 'en')?.url, 'https://lore.wangyufeng.org/og/ck3-events-en.jpg')

  const md = articleMarkdown({
    name: 'Ink and Bells on the Left Bank',
    text: 'Body text.',
    evExtra: {
      h: 'Historical context.',
      a: 'Les Tres Riches Heures · Limbourg Brothers',
      o: [['Browse bookstalls', 0, 'Fresh gall-ink smells of sleepless nights.']],
    },
    meta: { mod: CK3_EVENTS_MOD_ID, art: 'ck3_m1_paris', f: [], r: [] },
  }, 'ck3', 'event', 'ck3he_travel.0001', 'en')
  assert.ok(md.includes('Fresh gall-ink smells of sleepless nights.'))
  assert.ok(md.includes(CK3_EVENTS_MOD_ID))
  assert.ok(md.includes('/art/ck3_m1_paris.webp'))
})

test('built CK3 event shards have 100% WebP artwork coverage (1,260+ events) and valid list cover artwork', () => {
  const shardDir = path.join(ROOT, 'web', 'public', 'data', 'm', 'ck3', 'event')
  const artDir = path.join(ROOT, 'web', 'public', 'data', 'art')
  if (!fs.existsSync(shardDir) || !fs.existsSync(artDir)) return

  const webpFiles = new Set(fs.readdirSync(artDir).filter((f) => f.endsWith('.webp')).map((f) => f.slice(0, -5)))
  assert.ok(webpFiles.has(ck3EventCoverStem()), `CK3 event list cover artwork missing: ${ck3EventCoverStem()}.webp`)

  let totalEvents = 0
  for (const fn of fs.readdirSync(shardDir).filter((f) => f.endsWith('.json'))) {
    const shard = JSON.parse(fs.readFileSync(path.join(shardDir, fn), 'utf8'))
    for (const [key, meta] of Object.entries(shard)) {
      totalEvents++
      assert.equal(meta.mod, CK3_EVENTS_MOD_ID, `${key} mod ID mismatch`)
      assert.ok(meta.art, `${key} missing meta.art`)
      assert.ok(webpFiles.has(meta.art), `${key} references missing WebP: ${meta.art}.webp`)
    }
  }
  assert.ok(totalEvents >= 1260, `expected >= 1260 CK3 events, found ${totalEvents}`)
})
