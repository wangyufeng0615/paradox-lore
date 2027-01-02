import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { LANG_CODES, LANG_MAP, COMMUNITY_UI, ui, communityUi, communityPath, bucketOf, entryKey, fnv } from '../web/src/shared.js'
import { BUILD } from '../worker/build-info.js'
import worker from '../worker/index.js'
import { communityPageHtml, communityMarkdown, normalizeCommunityData, safeExternalUrl, safeAvatarPath } from '../worker/community-page.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const COMMUNITY_JSON_PATH = path.join(ROOT, 'web', 'public', 'data', 'community.json')
const SHELL_HTML = '<!doctype html><html lang="zh"><head><title>t</title><link rel="stylesheet" href="/assets/app.css"></head><body><header id="top"></header><main id="page" class="page"></main><script type="module" src="/assets/app.js"></script></body></html>'

function loadCommunityJson() {
  if (!fs.existsSync(COMMUNITY_JSON_PATH)) {
    execFileSync('python3', [path.join(ROOT, 'build', 'community.py')], { stdio: 'inherit' })
  }
  return JSON.parse(fs.readFileSync(COMMUNITY_JSON_PATH, 'utf8'))
}

function makeMockEnv(communityJson, extraAssets = {}) {
  globalThis.caches = { default: { match: async () => undefined, put: async () => {} } }
  return {
    ASSETS: {
      async fetch(req) {
        const p = new URL(req.url).pathname
        if (p === '/shell.html') {
          return new Response(SHELL_HTML, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } })
        }
        if (p === `${BUILD.data}/community.json`) {
          return new Response(JSON.stringify(communityJson), { status: 200, headers: { 'Content-Type': 'application/json' } })
        }
        if (p in extraAssets) {
          return new Response(JSON.stringify(extraAssets[p]), { status: 200, headers: { 'Content-Type': 'application/json' } })
        }
        return new Response('Not Found', { status: 404 })
      },
    },
  }
}

test('all 11 UI languages have localized COMMUNITY_UI copy with zero em-dashes and zero emoji', () => {
  const EM_DASH_RE = /——|—|--/
  const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u
  for (const lang of LANG_CODES) {
    assert.ok(COMMUNITY_UI[lang], `Missing COMMUNITY_UI[${lang}]`)
    const ct = communityUi(lang)
    for (const key of ['nav', 'title', 'pageTitle', 'all', 'filterLabel', 'inviteText', 'inviteBrowse', 'inviteQueue', 'empty']) {
      assert.equal(typeof ct[key], 'string')
      assert.ok(ct[key].trim().length > 0, `Empty COMMUNITY_UI.${lang}.${key}`)
      assert.ok(!EM_DASH_RE.test(ct[key]), `Em-dash in COMMUNITY_UI.${lang}.${key}: ${ct[key]}`)
      assert.ok(!EMOJI_RE.test(ct[key]), `Emoji in COMMUNITY_UI.${lang}.${key}: ${ct[key]}`)
    }
    const d = ct.desc(30, 8)
    const s = ct.stat(30, 8)
    assert.ok(!EM_DASH_RE.test(d), `Em-dash in COMMUNITY_UI.${lang}.desc: ${d}`)
    assert.ok(!EM_DASH_RE.test(s), `Em-dash in COMMUNITY_UI.${lang}.stat: ${s}`)
    const btnLabel = ui(lang).editEntryBtn
    assert.ok(ct.inviteText.includes(btnLabel), `COMMUNITY_UI.${lang}.inviteText must quote exact editEntryBtn (${btnLabel}): ${ct.inviteText}`)
  }
  assert.equal(communityPath('zh'), '/zh/community')
  assert.equal(communityPath('en'), '/en/community')
})

test('all 11 /{lang}/community SSR pages return HTTP 200 with all 30+ contributors, valid canonical, reciprocal hreflang, JSON-LD, and valid avatars', async () => {
  const raw = loadCommunityJson()
  assert.ok(raw.length >= 30, `Expected >= 30 contributors, got ${raw.length}`)
  const env = makeMockEnv(raw)
  const ctx = { waitUntil() {} }

  for (const lang of LANG_CODES) {
    const res = await worker.fetch(new Request(`https://lore.wangyufeng.org/${lang}/community`), env, ctx)
    assert.equal(res.status, 200, `Expected HTTP 200 for /${lang}/community`)
    const body = await res.text()

    // Canonical & reciprocal hreflang across all 11 languages + x-default
    assert.ok(body.includes(`<link rel="canonical" href="https://lore.wangyufeng.org/${lang}/community" />`), `Missing canonical for ${lang}`)
    for (const alt of LANG_CODES) {
      assert.ok(
        body.includes(`<link rel="alternate" hreflang="${LANG_MAP[alt].bcp47}" href="https://lore.wangyufeng.org/${alt}/community" />`),
        `Missing hreflang=${alt} on /${lang}/community`,
      )
    }
    assert.ok(body.includes('<link rel="alternate" hreflang="x-default" href="https://lore.wangyufeng.org/en/community" />'))

    // BreadcrumbList + CollectionPage JSON-LD
    assert.ok(body.includes('"@type":"BreadcrumbList"') || body.includes('"@type": "BreadcrumbList"'))
    assert.ok(body.includes('"@type":"CollectionPage"') || body.includes('"@type": "CollectionPage"'))

    // Active top nav link
    assert.ok(body.includes(`id="nav-comm" href="/${lang}/community" class="on"`), `Missing active nav-comm on /${lang}/community`)

    // Every contributor present in SSR HTML
    for (const c of raw) {
      assert.ok(body.includes(`id="contributor-${c.id}"`), `Missing contributor card ${c.id} (${c.name}) on /${lang}/community`)
    }

    // All referenced avatar images exist on disk under web/public/
    const imgMatches = [...body.matchAll(/<img class="cw-av" src="([^"]+)"/g)]
    assert.ok(imgMatches.length >= 16, `Expected >= 16 avatar images, got ${imgMatches.length}`)
    for (const m of imgMatches) {
      const diskPath = path.join(ROOT, 'web', 'public', m[1].replace(/^\/+/, ''))
      assert.ok(fs.existsSync(diskPath), `Broken avatar image on disk: ${m[1]}`)
      assert.ok(fs.statSync(diskPath).size > 500, `Avatar image too small: ${m[1]}`)
    }
  }
})

test('soft navigation (?frag=1), markdown (/.md & Accept), and /community redirect work cleanly', async () => {
  const raw = loadCommunityJson()
  const env = makeMockEnv(raw)
  const ctx = { waitUntil() {} }

  // Soft navigation fragment
  const fragRes = await worker.fetch(new Request('https://lore.wangyufeng.org/zh/community?frag=1'), env, ctx)
  assert.equal(fragRes.status, 200)
  const frag = await fragRes.json()
  assert.equal(frag.activeSection, 'community')
  assert.equal(frag.game, '')
  assert.ok(frag.html.includes('contributor-virgel'))
  assert.ok(frag.html.includes('contributor-dglab-jiaolang'))

  // .md route
  const mdRes = await worker.fetch(new Request('https://lore.wangyufeng.org/en/community.md'), env, ctx)
  assert.equal(mdRes.status, 200)
  assert.ok((mdRes.headers.get('content-type') || '').includes('text/markdown'))
  const mdText = await mdRes.text()
  for (const c of raw) {
    assert.ok(mdText.includes(c.name), `Missing ${c.name} in /en/community.md`)
  }

  // Accept: text/markdown content negotiation
  const negRes = await worker.fetch(
    new Request('https://lore.wangyufeng.org/zh/community', { headers: { Accept: 'text/markdown' } }),
    env,
    ctx,
  )
  assert.equal(negRes.status, 200)
  assert.ok((negRes.headers.get('content-type') || '').includes('text/markdown'))

  // /community language negotiation redirect
  const redirRes = await worker.fetch(
    new Request('https://lore.wangyufeng.org/community', { headers: { 'Accept-Language': 'zh-CN,zh;q=0.9' } }),
    env,
    ctx,
  )
  assert.equal(redirRes.status, 302)
  assert.equal(redirRes.headers.get('location'), '/zh/community')
})

test('/{lang}/community?game=<g> isolates edge cache keys without poisoning bare /{lang}/community', async () => {
  const raw = loadCommunityJson()
  const env = makeMockEnv(raw)
  const store = new Map()
  globalThis.caches = {
    default: {
      match: async (req) => store.get(req.url)?.clone(),
      put: async (req, res) => { store.set(req.url, res.clone()) },
    },
  }
  const ctx = { waitUntil(p) { return p } }

  const rCk3 = await worker.fetch(new Request('https://lore.wangyufeng.org/zh/community?game=ck3'), env, ctx)
  assert.equal(rCk3.status, 200)
  assert.ok((await rCk3.text()).includes('data-cw-init="ck3"'))

  // Bare /zh/community MUST NOT inherit ck3 from cache
  const rBase = await worker.fetch(new Request('https://lore.wangyufeng.org/zh/community'), env, ctx)
  assert.equal(rBase.status, 200)
  assert.equal(rBase.headers.get('x-cache'), 'MISS')
  assert.ok((await rBase.text()).includes('data-cw-init="all"'))

  // Invalid game param falls back cleanly to base cache key (bounded cardinality)
  const rBad = await worker.fetch(new Request('https://lore.wangyufeng.org/zh/community?game=invalid_xyz'), env, ctx)
  assert.equal(rBad.status, 200)
  assert.equal(rBad.headers.get('x-cache'), 'HIT')
  assert.ok((await rBad.text()).includes('data-cw-init="all"'))
  assert.equal(store.size, 2)
})

test('scripts/finalize.mjs hashes worker/community-page.js and configures /avatars/* headers', () => {
  const src = fs.readFileSync(path.join(ROOT, 'scripts', 'finalize.mjs'), 'utf8')
  assert.ok(src.includes('../worker/community-page.js'), 'finalize.mjs must hash worker/community-page.js')
  assert.ok(src.includes('/avatars/*'), 'finalize.mjs must configure /avatars/* static headers')
})

test('XSS payloads and unsafe URLs/avatars are strictly escaped or rejected', () => {
  assert.equal(safeExternalUrl('javascript:alert(1)'), null)
  assert.equal(safeExternalUrl('data:text/html,<script>alert(1)</script>'), null)
  assert.equal(safeExternalUrl('https://github.com/Schimotzki'), 'https://github.com/Schimotzki')
  assert.equal(safeAvatarPath('https://evil.example/a.png'), null)
  assert.equal(safeAvatarPath('/avatars/community/../../etc/passwd'), null)
  assert.equal(safeAvatarPath('/avatars/community/ren.webp'), '/avatars/community/ren.webp')

  const hostile = normalizeCommunityData([
    {
      id: 'xss-test',
      name: '<script>alert(1)</script>',
      url: 'javascript:alert(1)',
      avatar: 'javascript:alert(2)',
      platform: { en: '<img src=x onerror=alert(1)>', zh: '<b>bad</b>' },
      items: [
        {
          game: 'ck3',
          mod: 'ck3',
          mod_id: '3846107142',
          version: '1.0"><script>',
          en: '<svg onload=alert(1)>bad',
          zh: '<script>bad</script>',
          featured_entries: [],
        },
      ],
    },
  ])
  assert.equal(hostile[0].url, null)
  assert.equal(hostile[0].avatar, null)
  const rendered = communityPageHtml(hostile, 'en')
  assert.ok(!rendered.includes('<script>alert(1)</script>'))
  assert.ok(!rendered.includes('javascript:alert'))
  assert.ok(!rendered.includes('<svg onload='))
  assert.ok(rendered.includes('&lt;script&gt;alert(1)&lt;/script&gt;'))

  const md = communityMarkdown(hostile, 'en')
  assert.ok(!md.includes('javascript:alert'))
})

test('entry-level contributor credits render properly on entry pages (Warwickshire, Glamorgan, KCD Henry)', async () => {
  const raw = loadCommunityJson()
  const samples = [
    { game: 'ck3', kind: 'county', id: 'c_warwickshire', name: 'Warwickshire', who: 'Virgel', ver: '1.4.1' },
    { game: 'ck3', kind: 'county', id: 'c_glamorgan', name: 'Morgannwg', who: 'Virgel', ver: '1.8.0' },
    { game: 'ck3', kind: 'character', id: 'easteregg_henry_of_skalitz', name: 'Henry of Skalitz', who: '菅牧典', ver: '1.24.0' },
  ]
  const extraAssets = {}
  for (const s of samples) {
    const bucket = bucketOf(s.game, s.kind)
    const key = entryKey(s.game, s.kind, s.id)
    const h = fnv(key)
    const msCount = BUILD.metaShards[`${s.game}:${bucket}`]
    const tsCount = BUILD.txShards[`${s.game}:en:${bucket}`]
    const mPath = `${BUILD.data}/m/${s.game}/${bucket}/${String(h % msCount).padStart(3, '0')}.json`
    const tPath = `${BUILD.data}/tx/${s.game}/en/${bucket}/${String(h % tsCount).padStart(3, '0')}.json`
    const creditItem = raw.find((c) => c.name === s.who).items.find((it) => it.version === s.ver)
    extraAssets[mPath] = {
      ...(extraAssets[mPath] || {}),
      [key]: {
        mod: '3846107142',
        n: { en: s.name, zh: s.name },
        cr: [{ name: s.who, url: null, version: s.ver, text: { en: creditItem.en, zh: creditItem.zh } }],
      },
    }
    extraAssets[tPath] = {
      ...(extraAssets[tPath] || {}),
      [key]: [s.name, 'Historical lore paragraph.'],
    }
  }

  const env = makeMockEnv(raw, extraAssets)
  const ctx = { waitUntil() {} }
  for (const s of samples) {
    const res = await worker.fetch(new Request(`https://lore.wangyufeng.org/en/${s.game}/${s.kind}/${s.id}`), env, ctx)
    assert.equal(res.status, 200, `Expected 200 for ${s.game}/${s.kind}/${s.id}`)
    const html = await res.text()
    assert.ok(html.includes(s.who), `Missing contributor credit ${s.who} on ${s.id}`)
    assert.ok(html.includes(`(${s.ver})`), `Missing credit version ${s.ver} on ${s.id}`)
    assert.ok(html.includes('href="/en/community"'), `Missing Honor Wall link in credits section on ${s.id}`)
  }
})
