import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { BUILD } from '../worker/build-info.js'
import worker, {
  changelogOgImage,
  entryOgImage,
  fixesOgImage,
  gameOgImage,
  listPageOgImage,
  modFor,
  ogLangBucket,
  resolveEntryModId,
  siteOgImage,
  steamWorkshopUrl,
} from '../worker/index.js'
import {
  CK3_EVENTS_MOD_ID,
  CK3_FIXES_MOD_ID,
  EU5_FIXES_MOD_ID,
  LANG_CODES,
  bucketOf,
  entryKey,
  fnv,
  ui,
} from '../web/src/shared.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PUB_DIR = path.join(ROOT, 'web', 'public')
const SHELL_HTML = `<!DOCTYPE html><html lang="zh-Hans"><head><meta charset="utf-8" /><title>Shell</title>${BUILD.map.sheetTag}</head><body><header id="top"></header><main id="page" class="page"></main>${BUILD.map.appTag}</body></html>`

const MOD_IDS = {
  eu5Loc: '3830305546',
  eu5Char: '3833397845',
  eu5Exp: '3838927963',
  eu5Ev: '3864936534',
  eu5Fix: EU5_FIXES_MOD_ID,
  eu4: '3833082096',
  ck3Desc: '3846107142',
  ck3Ev: CK3_EVENTS_MOD_ID,
  ck3Fix: CK3_FIXES_MOD_ID,
  v3: '3845677160',
}

function addEntryShards(routes, { game, kind, id, mod, enName, zhName, enText, zhText, art = null }) {
  const bucket = bucketOf(game, kind)
  const key = entryKey(game, kind, id)
  const h = fnv(key)
  const msCount = BUILD.metaShards[`${game}:${bucket}`]
  assert.ok(msCount, `missing metaShards for ${game}:${bucket}`)
  const mPath = `${BUILD.data}/m/${game}/${bucket}/${String(h % msCount).padStart(3, '0')}.json`
  const metaObj = routes.get(mPath) ? JSON.parse(routes.get(mPath)._raw) : {}
  metaObj[key] = {
    mod,
    k: kind,
    n: { en: enName, zh: zhName },
    c: { en: [game.toUpperCase()], zh: [game.toUpperCase()] },
    ...(art ? { art } : {}),
    f: [],
    r: [],
  }
  const metaStr = JSON.stringify(metaObj)
  const metaRes = new Response(metaStr, { headers: { 'Content-Type': 'application/json' } })
  metaRes._raw = metaStr
  routes.set(mPath, metaRes)

  for (const [lang, nm, tx] of [
    ['en', enName, enText],
    ['zh', zhName, zhText],
    ['fr', enName, enText],
    ['ja', enName, enText],
  ]) {
    const tsCount = BUILD.txShards[`${game}:${lang}:${bucket}`]
    if (!tsCount) continue
    const tPath = `${BUILD.data}/tx/${game}/${lang}/${bucket}/${String(h % tsCount).padStart(3, '0')}.json`
    const txObj = routes.get(tPath) ? JSON.parse(routes.get(tPath)._raw) : {}
    txObj[key] = [nm, tx, art ? { h: 'Historical context.', o: [['Choice A', 1]], a: 'Museum Plaque' } : null]
    const txStr = JSON.stringify(txObj)
    const txRes = new Response(txStr, { headers: { 'Content-Type': 'application/json' } })
    txRes._raw = txStr
    routes.set(tPath, txRes)
  }
}

function makeMockEnv() {
  const routes = new Map()
  routes.set('/shell.html', new Response(SHELL_HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }))

  // Portals
  for (const g of ['ck3', 'v3', 'eu4']) {
    routes.set(`${BUILD.data}/portal/${g}.json`, Response.json({ counts: BUILD.games[g].counts, featured: {} }))
  }

  // Fixes spotlights
  routes.set(`${BUILD.data}/fixes/spotlights.json`, Response.json({
    ck3: { total: 1974, bio_fixes: 512, version: '1.0.0', spotlights: [] },
    eu5: { total: 456, bio_fixes: 120, version: '1.0.0', spotlights: [] },
  }))

  // Sample entries across all 4 games and all description + event mods
  addEntryShards(routes, {
    game: 'eu5', kind: 'location', id: 'paris', mod: MOD_IDS.eu5Loc,
    enName: 'Paris', zhName: '巴黎', enText: 'Capital on the Seine.', zhText: '塞纳河畔的法兰西都城。',
  })
  addEntryShards(routes, {
    game: 'eu5', kind: 'character', id: 'edward_iii', mod: MOD_IDS.eu5Char,
    enName: 'Edward III', zhName: '爱德华三世', enText: 'King of England in 1337.', zhText: '1337年在位的英格兰国王。',
  })
  addEntryShards(routes, {
    game: 'eu5', kind: 'country', id: 'FRA', mod: MOD_IDS.eu5Exp,
    enName: 'France', zhName: '法兰西', enText: 'Kingdom of France in 1337.', zhText: '1337年的法兰西王国。',
  })
  addEntryShards(routes, {
    game: 'eu5', kind: 'event', id: 'mhe_figures.1116', mod: MOD_IDS.eu5Ev,
    enName: 'Delacroix and Liberty', zhName: '德拉克洛瓦与自由女神',
    enText: 'Barricades in July 1830.', zhText: '1830年七月街垒。', art: 'xf_1116_delacroix_liberty',
  })
  addEntryShards(routes, {
    game: 'ck3', kind: 'county', id: 'c_ile_de_france', mod: MOD_IDS.ck3Desc,
    enName: 'Paris', zhName: '巴黎', enText: 'Seat of the Capetian kings.', zhText: '卡佩王朝王室驻跸之地。',
  })
  addEntryShards(routes, {
    game: 'ck3', kind: 'character', id: '1282', mod: MOD_IDS.ck3Desc,
    enName: 'Otto Ludolfing', zhName: '奥托·卢多尔夫', enText: 'Emperor Otto the Great.', zhText: '神圣罗马帝国皇帝奥托大帝。',
  })
  addEntryShards(routes, {
    game: 'ck3', kind: 'event', id: 'ck3he_travel.0001', mod: MOD_IDS.ck3Ev,
    enName: 'Ink and Bells', zhName: '左岸墨香与钟声',
    enText: 'Medieval Paris.', zhText: '中世纪巴黎。', art: 'ck3_m1_paris',
  })
  addEntryShards(routes, {
    game: 'v3', kind: 'company', id: 'company_east_india', mod: MOD_IDS.v3,
    enName: 'East India Company', zhName: '东印度公司', enText: 'Chartered trading empire.', zhText: '特许贸易与殖民公司。',
  })
  addEntryShards(routes, {
    game: 'eu4', kind: 'province', id: '118', mod: MOD_IDS.eu4,
    enName: 'Roma', zhName: '罗马', enText: 'The Eternal City.', zhText: '永恒之城罗马。',
  })

  // Lists across all 4 games
  for (const [game, kind] of [
    ['eu5', 'location'],
    ['eu5', 'country'],
    ['eu5', 'event'],
    ['ck3', 'county'],
    ['ck3', 'event'],
    ['v3', 'company'],
    ['eu4', 'province'],
  ]) {
    for (const lang of ['en', 'zh', 'fr', 'ja']) {
      routes.set(`${BUILD.data}/list/${game}/${kind}.${lang}.html`, new Response('<ul class="cols"><li><a href="#">Sample</a></li></ul>'))
    }
  }

  // Changelogs covering every game + fixes + events
  const clIndex = [
    { id: 'tiles-1.5.12', version: '1.5.12', date: '2027-01-02', mod: MOD_IDS.eu5Loc, game: 'eu5', title: { en: 'EU5 Tile Polish', zh: 'EU5 地块润色' }, summary: { en: 'Updated tile entries.', zh: '更新地块词条。' }, count: { en: 12, zh: 12 }, pages: { en: 1, zh: 1 } },
    { id: 'eu5-events-1.3.1', version: '1.3.1', date: '2027-01-02', mod: MOD_IDS.eu5Ev, game: 'eu5', title: { en: 'EU5 Events Update', zh: 'EU5 事件更新' }, summary: { en: 'Refined historical events.', zh: '优化历史事件。' }, count: { en: 20, zh: 20 }, pages: { en: 1, zh: 1 } },
    { id: 'eu5-fixes-1.0.0', version: '1.0.0', date: '2027-01-02', mod: MOD_IDS.eu5Fix, game: 'eu5', title: { en: 'EU5 Fixes Release', zh: 'EU5 关系修正发布' }, summary: { en: '456 genealogy fixes.', zh: '456 条家谱修正。' }, count: { en: 456, zh: 456 }, pages: { en: 1, zh: 1 } },
    { id: 'ck3-1.24.1', version: '1.24.1', date: '2027-01-02', mod: MOD_IDS.ck3Desc, game: 'ck3', title: { en: 'CK3 Immersive Bios', zh: 'CK3 史书语境改写' }, summary: { en: 'Rewrote character bios.', zh: '改写人物介绍。' }, count: { en: 82, zh: 82 }, pages: { en: 1, zh: 1 } },
    { id: 'ck3-events-1.2.1', version: '1.2.1', date: '2027-01-02', mod: MOD_IDS.ck3Ev, game: 'ck3', title: { en: 'CK3 Events Release', zh: 'CK3 事件更新' }, summary: { en: 'Added illustrated events.', zh: '新增图文事件。' }, count: { en: 40, zh: 40 }, pages: { en: 1, zh: 1 } },
    { id: 'ck3-fixes-1.0.0', version: '1.0.0', date: '2027-01-02', mod: MOD_IDS.ck3Fix, game: 'ck3', title: { en: 'CK3 Fixes Release', zh: 'CK3 关系修正发布' }, summary: { en: '1,974 genealogy fixes.', zh: '1,974 条家谱修正。' }, count: { en: 1974, zh: 1974 }, pages: { en: 1, zh: 1 } },
    { id: 'v3-1.9.0', version: '1.9.0', date: '2027-01-02', mod: MOD_IDS.v3, game: 'v3', title: { en: 'Victoria 3 Expansion', zh: '维多利亚 3 扩展' }, summary: { en: 'Expanded V3 companies.', zh: '扩充公司词条。' }, count: { en: 55, zh: 55 }, pages: { en: 1, zh: 1 } },
    { id: 'eu4-1.3.6', version: '1.3.6', date: '2027-01-02', mod: MOD_IDS.eu4, game: 'eu4', title: { en: 'EU4 Province Fixes', zh: 'EU4 省份勘误' }, summary: { en: 'Updated province lore.', zh: '更新省份介绍。' }, count: { en: 18, zh: 18 }, pages: { en: 1, zh: 1 } },
  ]
  routes.set(`${BUILD.data}/changelog/index.json`, Response.json(clIndex))
  for (const c of clIndex) {
    for (const l of ['en', 'zh']) {
      routes.set(`${BUILD.data}/changelog/${c.id}.${l}.html`, new Response('<section class="cl-item"><h2>Sample change</h2><p>Updated text.</p></section>'))
    }
  }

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

function extractMeta(html, attrName, attrVal) {
  const re = new RegExp(`<meta\\s+${attrName}="${attrVal}"\\s+content="([^"]+)"\\s*/>`)
  return html.match(re)?.[1] || null
}

function assertOgCardOnDisk(ogUrl) {
  const rel = new URL(ogUrl).pathname.replace(/^\/+/, '')
  const filePath = path.join(PUB_DIR, rel)
  assert.ok(fs.existsSync(filePath), `OG image URL ${ogUrl} missing static file at ${filePath}`)
}

test('modFor and ogLangBucket map all 4 games, 10 mods, and 11 languages accurately', () => {
  assert.equal(modFor('eu5', 'location'), MOD_IDS.eu5Loc)
  assert.equal(modFor('eu5', 'character'), MOD_IDS.eu5Char)
  assert.equal(modFor('eu5', 'country'), MOD_IDS.eu5Exp)
  assert.equal(modFor('eu5', 'dynasty'), MOD_IDS.eu5Exp)
  assert.equal(modFor('eu5', 'event'), MOD_IDS.eu5Ev)
  assert.equal(modFor('eu5', 'fixes'), MOD_IDS.eu5Fix)
  assert.equal(modFor('ck3', 'county'), MOD_IDS.ck3Desc)
  assert.equal(modFor('ck3', 'character'), MOD_IDS.ck3Desc)
  assert.equal(modFor('ck3', 'event'), MOD_IDS.ck3Ev)
  assert.equal(modFor('ck3', 'fixes'), MOD_IDS.ck3Fix)
  assert.equal(modFor('v3', 'company'), MOD_IDS.v3)
  assert.equal(modFor('v3', 'state'), MOD_IDS.v3)
  assert.equal(modFor('eu4', 'province'), MOD_IDS.eu4)
  assert.equal(modFor('eu4', 'wonder'), MOD_IDS.eu4)
  assert.equal(resolveEntryModId({ meta: {} }, 'ck3', 'county'), MOD_IDS.ck3Desc)
  assert.equal(resolveEntryModId({ meta: { mod: MOD_IDS.eu5Loc } }, 'eu5', 'location'), MOD_IDS.eu5Loc)

  // Strict language routing: ONLY zh gets -zh.jpg; all 10 non-ZH languages get -en.jpg
  for (const code of LANG_CODES) {
    assert.equal(ogLangBucket(code), code === 'zh' ? 'zh' : 'en', `ogLangBucket mismatch for ${code}`)
    const card = gameOgImage('ck3', code)
    assert.equal(card.width, 1200)
    assert.equal(card.height, 630)
    assert.equal(card.type, 'image/jpeg')
    assert.ok(!/——|—|--/.test(card.alt), `em-dash in OG alt for ${code}: ${card.alt}`)
    if (code !== 'zh') {
      assert.ok(card.url.endsWith('/og/ck3-en.jpg'), `non-ZH language ${code} must never get -zh.jpg, got ${card.url}`)
    } else {
      assert.ok(card.url.endsWith('/og/ck3-zh.jpg'))
    }
  }

  // Additional helper checks
  assert.equal(siteOgImage('fr').url, 'https://lore.wangyufeng.org/og/site-en.jpg')
  assert.equal(fixesOgImage('ck3', 'zh').url, 'https://lore.wangyufeng.org/og/fixes-zh.jpg')
  assert.equal(entryOgImage({ name: 'Roma' }, 'eu4', 'province', 'ja').url, 'https://lore.wangyufeng.org/og/eu4-en.jpg')
  assert.equal(listPageOgImage('v3', 'company', 'de').url, 'https://lore.wangyufeng.org/og/v3-en.jpg')
  assert.equal(changelogOgImage(null, 'ko').url, 'https://lore.wangyufeng.org/og/site-en.jpg')
})

test('regular entry pages across EU5, CK3, V3, EU4 render top art-head Steam CTA and per-game 1200x630 JPEG OG cards', async () => {
  globalThis.caches = { default: { match: async () => undefined, put: async () => {} } }
  const env = makeMockEnv()

  const cases = [
    { game: 'eu5', kind: 'location', id: 'paris', mod: MOD_IDS.eu5Loc, langs: ['en', 'zh', 'fr', 'ja'] },
    { game: 'eu5', kind: 'character', id: 'edward_iii', mod: MOD_IDS.eu5Char, langs: ['en', 'zh', 'fr'] },
    { game: 'eu5', kind: 'country', id: 'FRA', mod: MOD_IDS.eu5Exp, langs: ['en', 'zh', 'ja'] },
    { game: 'ck3', kind: 'county', id: 'c_ile_de_france', mod: MOD_IDS.ck3Desc, langs: ['en', 'zh', 'fr', 'ja'] },
    { game: 'ck3', kind: 'character', id: '1282', mod: MOD_IDS.ck3Desc, langs: ['en', 'zh'] },
    { game: 'v3', kind: 'company', id: 'company_east_india', mod: MOD_IDS.v3, langs: ['en', 'zh', 'fr', 'ja'] },
    { game: 'eu4', kind: 'province', id: '118', mod: MOD_IDS.eu4, langs: ['en', 'zh', 'fr'] },
  ]

  for (const c of cases) {
    const expectedWsUrl = steamWorkshopUrl(c.mod)
    for (const lang of c.langs) {
      const res = await worker.fetch(new Request(`https://lore.wangyufeng.org/${lang}/${c.game}/${c.kind}/${c.id}`), env, { waitUntil() {} })
      assert.equal(res.status, 200, `status failed for /${lang}/${c.game}/${c.kind}/${c.id}`)
      const html = await res.text()

      // Verify .steam-cta is inside <div class="art-head"> ... <div class="art-act"> ... </div></div>
      const headMatch = html.match(/<div class="art-head">[\s\S]*?<div class="art-act">[\s\S]*?<\/div><\/div>/)
      assert.ok(headMatch, `missing .art-head on /${lang}/${c.game}/${c.kind}/${c.id}`)
      const artHead = headMatch[0]
      assert.ok(
        artHead.includes(`class="steam-cta" href="${expectedWsUrl}"`),
        `art-head missing exact Workshop CTA ${expectedWsUrl} on /${lang}/${c.game}/${c.kind}/${c.id}`,
      )
      assert.ok(
        artHead.includes(`<span>${ui(lang).subscribeSteam}</span>`),
        `art-head missing localized CTA label (${lang}) on /${lang}/${c.game}/${c.kind}/${c.id}`,
      )

      // Verify exact per-game EN/ZH 1200x630 JPEG OG & Twitter card
      const expectedOg = `https://lore.wangyufeng.org/og/${c.game}-${lang === 'zh' ? 'zh' : 'en'}.jpg`
      assert.equal(extractMeta(html, 'property', 'og:image'), expectedOg)
      assert.equal(extractMeta(html, 'property', 'og:image:type'), 'image/jpeg')
      assert.equal(extractMeta(html, 'property', 'og:image:width'), '1200')
      assert.equal(extractMeta(html, 'property', 'og:image:height'), '630')
      assert.equal(extractMeta(html, 'name', 'twitter:image'), expectedOg)
      assert.ok(!extractMeta(html, 'property', 'og:image').endsWith('/og.jpg'), 'must not use legacy /og.jpg')
      if (lang !== 'zh') {
        assert.ok(!extractMeta(html, 'property', 'og:image').includes('-zh.jpg'), `non-ZH ${lang} got ZH OG card`)
      }
      assertOgCardOnDisk(expectedOg)

      // Verify SPA ?frag=1 also renders .steam-cta inside .art-head
      const frag = await worker.fetch(new Request(`https://lore.wangyufeng.org/${lang}/${c.game}/${c.kind}/${c.id}?frag=1`), env, { waitUntil() {} })
      assert.equal(frag.status, 200)
      const fragJson = await frag.json()
      assert.ok(fragJson.html.includes(`class="steam-cta" href="${expectedWsUrl}"`), `frag missing CTA for ${c.game}/${c.kind}`)
    }
  }
})

test('changelog detail pages render header Steam CTA linking to exact release mod and matching OG card', async () => {
  globalThis.caches = { default: { match: async () => undefined, put: async () => {} } }
  const env = makeMockEnv()

  const clCases = [
    { id: 'tiles-1.5.12', mod: MOD_IDS.eu5Loc, slug: 'eu5' },
    { id: 'eu5-events-1.3.1', mod: MOD_IDS.eu5Ev, slug: 'eu5-events' },
    { id: 'eu5-fixes-1.0.0', mod: MOD_IDS.eu5Fix, slug: 'fixes' },
    { id: 'ck3-1.24.1', mod: MOD_IDS.ck3Desc, slug: 'ck3' },
    { id: 'ck3-events-1.2.1', mod: MOD_IDS.ck3Ev, slug: 'ck3-events' },
    { id: 'ck3-fixes-1.0.0', mod: MOD_IDS.ck3Fix, slug: 'fixes' },
    { id: 'v3-1.9.0', mod: MOD_IDS.v3, slug: 'v3' },
    { id: 'eu4-1.3.6', mod: MOD_IDS.eu4, slug: 'eu4' },
  ]

  for (const c of clCases) {
    const expectedWsUrl = steamWorkshopUrl(c.mod)
    for (const lang of ['en', 'zh', 'fr', 'ja']) {
      const res = await worker.fetch(new Request(`https://lore.wangyufeng.org/${lang}/changelog/${c.id}`), env, { waitUntil() {} })
      assert.equal(res.status, 200, `changelog ${c.id} (${lang}) status`)
      const html = await res.text()

      const clHead = html.match(/<div class="cl-head">[\s\S]*?<\/div>\s*<p class="cl-sum">/)
      assert.ok(clHead, `missing .cl-head on /${lang}/changelog/${c.id}`)
      assert.ok(
        clHead[0].includes(`class="steam-cta" href="${expectedWsUrl}"`),
        `changelog ${c.id} (${lang}) missing exact Workshop CTA ${expectedWsUrl}`,
      )
      assert.ok(
        clHead[0].includes(`<span>${ui(lang).subscribeSteam}</span>`),
        `changelog ${c.id} (${lang}) missing localized CTA label`,
      )

      const expectedOg = `https://lore.wangyufeng.org/og/${c.slug}-${lang === 'zh' ? 'zh' : 'en'}.jpg`
      assert.equal(extractMeta(html, 'property', 'og:image'), expectedOg)
      assert.equal(extractMeta(html, 'property', 'og:image:type'), 'image/jpeg')
      assert.equal(extractMeta(html, 'property', 'og:image:width'), '1200')
      assert.equal(extractMeta(html, 'property', 'og:image:height'), '630')
      assert.equal(extractMeta(html, 'name', 'twitter:image'), expectedOg)
      assertOgCardOnDisk(expectedOg)

      const frag = await worker.fetch(new Request(`https://lore.wangyufeng.org/${lang}/changelog/${c.id}?frag=1`), env, { waitUntil() {} })
      assert.equal(frag.status, 200)
      const fragJson = await frag.json()
      assert.ok(fragJson.html.includes(`class="steam-cta" href="${expectedWsUrl}"`), `frag changelog ${c.id} missing CTA`)
    }
  }
})

test('portals, fixes, list pages, and changelog index route to exact per-game/site/fixes OG cards and list CTAs', async () => {
  globalThis.caches = { default: { match: async () => undefined, put: async () => {} } }
  const env = makeMockEnv()

  const ogRoutes = [
    ['/en/', 'site-en.jpg'],
    ['/zh/', 'site-zh.jpg'],
    ['/fr/', 'site-en.jpg'],
    ['/ja/', 'site-en.jpg'],
    ['/en/changelog', 'site-en.jpg'],
    ['/zh/changelog', 'site-zh.jpg'],
    ['/fr/changelog', 'site-en.jpg'],
    ['/en/eu5/', 'eu5-en.jpg'],
    ['/zh/eu5/', 'eu5-zh.jpg'],
    ['/en/ck3/', 'ck3-en.jpg'],
    ['/zh/ck3/', 'ck3-zh.jpg'],
    ['/fr/ck3/', 'ck3-en.jpg'],
    ['/en/v3/', 'v3-en.jpg'],
    ['/zh/v3/', 'v3-zh.jpg'],
    ['/ja/v3/', 'v3-en.jpg'],
    ['/en/eu4/', 'eu4-en.jpg'],
    ['/zh/eu4/', 'eu4-zh.jpg'],
    ['/en/ck3/fixes', 'fixes-en.jpg'],
    ['/zh/ck3/fixes', 'fixes-zh.jpg'],
    ['/en/eu5/fixes', 'fixes-en.jpg'],
    ['/zh/eu5/fixes', 'fixes-zh.jpg'],
    ['/en/eu5/list/event', 'eu5-events-en.jpg'],
    ['/zh/eu5/list/event', 'eu5-events-zh.jpg'],
    ['/en/ck3/list/event', 'ck3-events-en.jpg'],
    ['/zh/ck3/list/event', 'ck3-events-zh.jpg'],
    ['/en/eu5/list/location', 'eu5-en.jpg'],
    ['/zh/eu5/list/country', 'eu5-zh.jpg'],
    ['/fr/ck3/list/county', 'ck3-en.jpg'],
    ['/en/v3/list/company', 'v3-en.jpg'],
    ['/zh/eu4/list/province', 'eu4-zh.jpg'],
  ]

  for (const [reqPath, expectedFile] of ogRoutes) {
    const res = await worker.fetch(new Request(`https://lore.wangyufeng.org${reqPath}`), env, { waitUntil() {} })
    assert.equal(res.status, 200, `status failed for ${reqPath}`)
    const html = await res.text()
    const expectedOg = `https://lore.wangyufeng.org/og/${expectedFile}`
    assert.equal(extractMeta(html, 'property', 'og:image'), expectedOg, `og:image mismatch on ${reqPath}`)
    assert.equal(extractMeta(html, 'property', 'og:image:type'), 'image/jpeg', `og:image:type mismatch on ${reqPath}`)
    assert.equal(extractMeta(html, 'property', 'og:image:width'), '1200', `og:image:width mismatch on ${reqPath}`)
    assert.equal(extractMeta(html, 'property', 'og:image:height'), '630', `og:image:height mismatch on ${reqPath}`)
    assert.equal(extractMeta(html, 'name', 'twitter:image'), expectedOg, `twitter:image mismatch on ${reqPath}`)
    assertOgCardOnDisk(expectedOg)
  }

  // Regular list pages also have crisp .list-head Steam CTA matching exact mod
  for (const [reqPath, expectedMod] of [
    ['/en/eu5/list/location', MOD_IDS.eu5Loc],
    ['/zh/eu5/list/country', MOD_IDS.eu5Exp],
    ['/fr/ck3/list/county', MOD_IDS.ck3Desc],
    ['/en/v3/list/company', MOD_IDS.v3],
    ['/zh/eu4/list/province', MOD_IDS.eu4],
  ]) {
    const res = await worker.fetch(new Request(`https://lore.wangyufeng.org${reqPath}`), env, { waitUntil() {} })
    const html = await res.text()
    assert.ok(html.includes('<div class="list-head">'), `missing .list-head on ${reqPath}`)
    assert.ok(html.includes(`class="steam-cta" href="${steamWorkshopUrl(expectedMod)}"`), `missing exact mod CTA on ${reqPath}`)
  }
})
