import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { BUILD } from '../worker/build-info.js'
import worker from '../worker/index.js'
import {
  EU5_MOD_COUNT,
  GAMES,
  LANG_CODES,
  MODS,
  TOTAL_MOD_COUNT,
  bucketOf,
  entryKey,
  fnv,
  ui,
} from '../web/src/shared.js'
import {
  buildArticleTitle,
  buildHomeJsonLd,
  buildPortalJsonLd,
  formatEntryTitleName,
} from '../worker/seo-helpers.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SHELL_HTML = `<!DOCTYPE html><html lang="zh-Hans"><head><meta charset="utf-8" /><title>Shell</title>${BUILD.map.sheetTag}</head><body><header id="top"></header><main id="page" class="page"></main>${BUILD.map.appTag}</body></html>`

if (!globalThis.caches) {
  globalThis.caches = {
    default: {
      async match() { return null },
      async put() {},
    },
  }
}

function makeDistEnv() {
  return {
    ASSETS: {
      async fetch(req) {
        const u = new URL(req.url)
        if (u.pathname === '/shell.html') {
          return new Response(SHELL_HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
        }
        const fp = path.join(ROOT, 'dist', u.pathname.replace(/^\/+/, ''))
        if (!fs.existsSync(fp)) return new Response('Not Found', { status: 404 })
        return new Response(fs.readFileSync(fp), { headers: { 'Content-Type': 'application/json; charset=utf-8' } })
      },
    },
  }
}

function makeCtx() {
  return { waitUntil() {} }
}

function extractJsonLd(html) {
  const m = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)
  assert.ok(m, 'Expected application/ld+json script tag')
  return JSON.parse(m[1])
}

test('entry <title> includes prominent common historical aliases without em-dashes or duplication', async () => {
  const env = makeDistEnv()
  const cases = [
    ['/en/ck3/character/6392', 'Charlemagne', 'Karl (Charlemagne)'],
    ['/zh/ck3/character/6392', '查理曼', '卡尔·加洛林（查理曼）'],
    ['/zh/ck3/character/140', '征服者威廉', '威廉·德·诺曼底（征服者威廉）'],
    ['/en/ck3/character/140', 'William the Conqueror', 'William de Normandie (William the Conqueror)'],
    ['/en/ck3/character/226000', 'Saladin', 'Yusuf Ayyubid (Saladin)'],
    ['/zh/ck3/character/226000', '萨拉丁', '优素福·阿尤布（萨拉丁）'],
    ['/en/ck3/character/125501', 'Genghis Khan', 'Temüjin Borjigin (Genghis Khan)'],
    ['/zh/ck3/character/125501', '成吉思汗', '铁木真·孛儿只斤（成吉思汗）'],
  ]
  for (const [reqPath, mustContain, expectedPrefix] of cases) {
    const res = await worker.fetch(new Request(`https://lore.wangyufeng.org${reqPath}`), env, makeCtx())
    assert.equal(res.status, 200, `Expected 200 for ${reqPath}`)
    const html = await res.text()
    const titleMatch = html.match(/<title>([^<]+)<\/title>/)
    assert.ok(titleMatch, `Expected <title> for ${reqPath}`)
    const title = titleMatch[1]
    assert.ok(title.includes(mustContain), `Expected "${mustContain}" in <title> for ${reqPath}, got: ${title}`)
    assert.ok(title.startsWith(expectedPrefix), `Expected title starting with "${expectedPrefix}", got: ${title}`)
    assert.ok(!/[—–]/.test(title), `Em-dash/en-dash leaked into <title>: ${title}`)

    const ld = extractJsonLd(html)
    const article = ld['@graph'].find((n) => n['@type'] === 'Article')
    assert.ok(article, `Expected Article JSON-LD for ${reqPath}`)
    assert.match(article.dateModified || '', /^\d{4}-\d{2}-\d{2}$/, `Expected ISO dateModified on Article for ${reqPath}`)
    assert.equal(article.alternateName, mustContain)
  }
})

test('formatEntryTitleName avoids duplicating alias already contained in primary name', () => {
  assert.equal(formatEntryTitleName('Charlemagne', { ta: { en: 'Charlemagne' } }, 'en'), 'Charlemagne')
  assert.equal(formatEntryTitleName('Karl', { ta: { en: 'Charlemagne' } }, 'en'), 'Karl (Charlemagne)')
  assert.equal(formatEntryTitleName('卡尔·加洛林', { ta: { zh: '查理曼' } }, 'zh'), '卡尔·加洛林（查理曼）')
  const title = buildArticleTitle({ name: 'Karl', meta: { ta: { en: 'Charlemagne' } } }, 'ck3', 'character', 'en')
  assert.ok(title.includes('Karl (Charlemagne)'))
  assert.ok(!title.includes('—'))
})

test('WebSite JSON-LD includes valid SearchAction and SoftwareApplication nodes on hub and game portals', async () => {
  const env = makeDistEnv()
  for (const lang of ['en', 'zh']) {
    const res = await worker.fetch(new Request(`https://lore.wangyufeng.org/${lang}/`), env, makeCtx())
    assert.equal(res.status, 200)
    const ld = extractJsonLd(await res.text())
    const website = ld['@graph'].find((n) => n['@type'] === 'WebSite')
    assert.ok(website, `Missing WebSite JSON-LD for /${lang}/`)
    assert.equal(website.potentialAction?.['@type'], 'SearchAction')
    assert.equal(
      website.potentialAction?.target?.urlTemplate,
      `https://lore.wangyufeng.org/${lang}/?q={search_term_string}`,
    )
    assert.equal(website.potentialAction?.['query-input'], 'required name=search_term_string')

    const apps = ld['@graph'].filter((n) => n['@type'] === 'SoftwareApplication')
    assert.equal(apps.length, TOTAL_MOD_COUNT, `Expected ${TOTAL_MOD_COUNT} SoftwareApplication nodes on /${lang}/`)
    for (const app of apps) {
      assert.equal(app.isAccessibleForFree, true)
      assert.equal(app.offers?.price, '0')
      assert.match(app.url, /^https:\/\/steamcommunity\.com\/sharedfiles\/filedetails\/\?id=\d+$/)
    }
  }

  for (const game of ['eu5', 'ck3', 'v3', 'eu4']) {
    const res = await worker.fetch(new Request(`https://lore.wangyufeng.org/en/${game}/`), env, makeCtx())
    assert.equal(res.status, 200)
    const ld = extractJsonLd(await res.text())
    const apps = ld['@graph'].filter((n) => n['@type'] === 'SoftwareApplication')
    assert.equal(apps.length, GAMES[game].mods.length, `Expected ${GAMES[game].mods.length} SoftwareApplication nodes on /en/${game}/`)
  }

  // Verify ?q= URL on hub serves HTTP 200 cleanly (client main.js reads ?q= and executes search)
  const qRes = await worker.fetch(new Request('https://lore.wangyufeng.org/en/?q=Charlemagne'), env, makeCtx())
  assert.equal(qRes.status, 200)
  const qHtml = await qRes.text()
  assert.ok(qHtml.includes('id="q"'), 'Expected search input #q on /en/?q=Charlemagne')
})

test('all 11 languages report accurate dynamic mod counts with zero stale six/eight/four/three strings', () => {
  assert.equal(TOTAL_MOD_COUNT, 10)
  assert.equal(EU5_MOD_COUNT, 5)
  const stalePattern = /\b(?:six|eight|four|three|trois|drei|sechs|tres|seis|três|trzech|sześciu|трёх|шести|üç|altı)\b[^,\n]{0,30}mod|(?:六|八|四|三)\s*款|三件套|3\s*本|6\s*本|3종|6종/i
  for (const lang of LANG_CODES) {
    const t = ui(lang)
    const samples = [
      t.siteDesc,
      t.eu5Lead(46375),
      t.changelogDesc,
      t.collection,
    ]
    for (const text of samples) {
      assert.ok(text && text.length > 0, `Empty copy in lang=${lang}`)
      assert.ok(!stalePattern.test(text), `Stale mod count in lang=${lang}: ${text}`)
      assert.ok(!/——|—/.test(text), `Em-dash in updated lang=${lang} copy: ${text}`)
    }
    assert.ok(t.siteDesc.includes(String(TOTAL_MOD_COUNT)), `siteDesc missing ${TOTAL_MOD_COUNT} in lang=${lang}: ${t.siteDesc}`)
    assert.ok(t.eu5Lead(46375).includes(String(EU5_MOD_COUNT)), `eu5Lead missing ${EU5_MOD_COUNT} in lang=${lang}: ${t.eu5Lead(46375)}`)
    assert.ok(t.changelogDesc.includes(String(TOTAL_MOD_COUNT)), `changelogDesc missing ${TOTAL_MOD_COUNT} in lang=${lang}: ${t.changelogDesc}`)
  }
})
