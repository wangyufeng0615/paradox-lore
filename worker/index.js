// lore.wangyufeng.org 边缘程序（H2O 的 P 社 Mod 百科：四作、6 款 Mod、11 种官方语言）
// 路由架构：
//  - /{lang}/               -> 四作百科总首页（超轻量 ~9 KB，无重型地图包）
//  - /{lang}/eu5/           -> EU5 交互地图与首页（独立规范路径 + 全链路预加载）
//  - /{lang}/eu5/map/...    -> EU5 地图定位/高亮
//  - /{lang}/eu5/list/...   -> EU5 索引表
//  - /{lang}/eu5/{kind}/{id}-> EU5 词条正文（支持 .md）
//  - /{lang}/eu4/... /ck3/... /v3/... -> EU4 / CK3 / Victoria 3 门户、列表、词条
//  - 旧 EU5 无前缀链接（/{lang}/{eu5_kind}/{id}、/{lang}/list/...、/{lang}/map/...）一律 301 永久重定向至 /{lang}/eu5/...
import { BUILD } from './build-info.js'
import { pickCoordinates, pickLocation } from './map-pick.js'
import { LOC_POS_SHARDS } from '../web/src/map-data.js'
import { handleSuggestionsApi } from './suggestions.js'
import { COMMUNITY_FILTER_GAMES, communityPageHtml, communityMarkdown, communityJsonLd, normalizeCommunityData, communityStats } from './community-page.js'
import {
  SITE, CK3_EVENTS_MOD_ID, CK3_FIXES_MOD_ID, EU5_FIXES_MOD_ID, LANGS, LANG_CODES, LANG_SET, LANG_MAP, GAME_LANGS, GAME_LIST, GAMES, MODS,
  ui, communityUi, kindLabel, fieldLabel, relLabel, gameName, gameShort, modName, gameKinds, modKinds,
  esc, fnv, bucketOf, entryKey, entryPath, gameHomePath, listPath, fixesPath, communityPath, modPrimaryPath, modCount, effectiveLang,
  fixUi, fixCatLabel, fixRegLabel, fixRelLabel,
  renderRichText, stripLinks, markdownLinks, paras,
} from '../web/src/shared.js'

const ID_RE = /^[A-Za-z0-9_.-]{1,120}$/
const CL_ID_RE = /^[a-z0-9.-]{1,80}$/
const TILE_RE = /^tiles\/(\d)\/(\d{1,2})\/(\d{1,2})\.pbf$/
const TILE_OV_RE = /^tiles-(?:ov|cul|rel)\/(\d)\/(\d{1,2})\/(\d{1,2})\.pbf$/
const GLYPH_RE = /^\/glyphs\/[A-Za-z0-9% _-]+\/\d+-\d+\.pbf$/
const SEARCH_RE = /^search\/(?:(eu5|eu4|ck3|v3)\/)?([a-z]{2})\.json$/
const NAMES_RE = /^names\/(eu5|ck3|v3)\/([a-z]{2})\.json$/
const TBL_RE = /^tbl\/(eu5|eu4|ck3|v3)\/([a-z_]+)\.json$/
const FIXES_RE = /^fixes\/(ck3|eu5)\.json$/
const FIXES_MOD_IDS = { ck3: CK3_FIXES_MOD_ID, eu5: EU5_FIXES_MOD_ID }
const EU5_KINDS = new Set(gameKinds('eu5', BUILD.games))
const EU5_EVENTS_MOD_ID = '3864936534'
const EVENT_MOD_IDS = { eu5: EU5_EVENTS_MOD_ID, ck3: CK3_EVENTS_MOD_ID }
const DEFAULT_EU5_EVENT_COVER = 'xf_1116_delacroix_liberty'
const DEFAULT_CK3_EVENT_COVER = 'ck3_m8_b1066_anglo_norman_embroidery'
const STEAM_ICON = '<svg class="cta-ico" viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M11.98 2a10 10 0 0 0-9.95 9.1l5.35 2.21a2.84 2.84 0 0 1 1.6-.49l2.4-3.48v-.05a3.79 3.79 0 1 1 3.79 3.79h-.09l-3.42 2.44a2.84 2.84 0 0 1-5.65.43L2.2 14.37A10 10 0 1 0 11.98 2Zm-3.6 15.05-1.22-.5a2.14 2.14 0 0 0 3.93-1.15 2.14 2.14 0 0 0-2.14-2.14c-.3 0-.59.06-.86.18l1.26.52a1.57 1.57 0 1 1-1.2 2.9l.23.19Zm6.79-5.23a2.53 2.53 0 1 0 0-5.06 2.53 2.53 0 0 0 0 5.06Zm0-.63a1.9 1.9 0 1 1 0-3.8 1.9 1.9 0 0 1 0 3.8Z"/></svg>'

export function steamWorkshopUrl(modId) {
  return `https://steamcommunity.com/sharedfiles/filedetails/?id=${modId}`
}

function steamSubscribeCtaHtml(modId, lang) {
  const t = ui(lang)
  const label = t.subscribeSteam || t.workshop
  return `<a class="steam-cta" href="${steamWorkshopUrl(modId)}" target="_blank" rel="noopener">${STEAM_ICON}<span>${esc(label)}</span><span class="cta-ext" aria-hidden="true">↗</span></a>`
}

export function eu5EventCoverStem() {
  return BUILD.eu5EventCover || DEFAULT_EU5_EVENT_COVER
}

export function ck3EventCoverStem() {
  return BUILD.ck3EventCover || DEFAULT_CK3_EVENT_COVER
}

export function eventCoverStem(game) {
  if (game === 'eu5') return eu5EventCoverStem()
  if (game === 'ck3') return ck3EventCoverStem()
  return null
}

export function eu5EventArtRel(artStem) {
  return artStem ? `${BUILD.data}/art/${encodeURIComponent(artStem)}.webp` : null
}

export const eventArtRel = eu5EventArtRel

export function eventOgImage(entry, game, kind, lang) {
  if (kind !== 'event') return null
  const stem = entry?.meta?.art || eventCoverStem(game)
  const rel = eu5EventArtRel(stem)
  if (!rel) return null
  return {
    url: `${SITE}${rel}`,
    rel,
    width: 800,
    height: 320,
    type: 'image/webp',
    alt: entry?.evExtra?.a || entry?.name || kindLabel('event', lang),
  }
}

export function listOgImage(game, kind, lang) {
  if (kind !== 'event') return null
  const stem = eventCoverStem(game)
  const rel = eu5EventArtRel(stem)
  if (!rel) return null
  return {
    url: `${SITE}${rel}`,
    rel,
    width: 800,
    height: 320,
    type: 'image/webp',
    alt: `${kindLabel(kind, lang)} — ${gameName(game, lang)}`,
  }
}

const AUTHOR = { '@type': 'Person', name: 'H2O (Wang Yufeng)', url: 'https://wangyufeng.org/' }
const PUBLISHER = { '@type': 'Organization', name: "H2O's Paradox Mod Wiki", url: `${SITE}/`, logo: { '@type': 'ImageObject', url: `${SITE}/og.jpg` } }
const GAME_SCHEMA = {
  eu5: { '@type': 'VideoGame', name: 'Europa Universalis V', alternateName: ['EU5', '欧陆风云5'], publisher: { '@type': 'Organization', name: 'Paradox Interactive' } },
  eu4: { '@type': 'VideoGame', name: 'Europa Universalis IV', alternateName: ['EU4', '欧陆风云4'], publisher: { '@type': 'Organization', name: 'Paradox Interactive' } },
  ck3: { '@type': 'VideoGame', name: 'Crusader Kings III', alternateName: ['CK3', '十字军之王3'], publisher: { '@type': 'Organization', name: 'Paradox Interactive' } },
  v3:  { '@type': 'VideoGame', name: 'Victoria 3', alternateName: ['V3', '维多利亚3'], publisher: { '@type': 'Organization', name: 'Paradox Interactive' } },
}

const CSP = [
  "default-src 'self'",
  `script-src 'self' 'sha256-${BUILD.map.integrity}' https://static.cloudflareinsights.com https://challenges.cloudflare.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self' https://cloudflareinsights.com https://challenges.cloudflare.com",
  "frame-src https://challenges.cloudflare.com",
  "worker-src 'self' blob:",
  'child-src blob: https://challenges.cloudflare.com',
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  'upgrade-insecure-requests',
].join('; ')

const safeDecode = (s) => { try { return decodeURIComponent(s) } catch { return '' } }

const SECURITY = {
  'Content-Security-Policy': CSP,
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Permitted-Cross-Domain-Policies': 'none',
  'X-Frame-Options': 'DENY',
}

const headers = (extra = {}) => ({ ...SECURITY, ...extra })

const PAGE_CC = 'public, max-age=1800, s-maxage=86400, stale-while-revalidate=604800'
const REDIR_CC = 'public, max-age=86400, s-maxage=604800'
const PAGE_ETAG = `W/"${BUILD.id}"`
const CONTENT_SIGNAL = 'search=yes, ai-input=yes, ai-train=yes'
const DISCOVERY_LINKS = [
  '</llms.txt>; rel="describedby"; type="text/markdown"',
  '</sitemap.xml>; rel="sitemap"; type="application/xml"',
  '</.well-known/api-catalog>; rel="api-catalog"',
]
const API_CATALOG_JSON = JSON.stringify({
  linkset: [
    {
      anchor: `${SITE}/`,
      'service-doc': [
        { href: `${SITE}/llms.txt`, type: 'text/markdown' },
        { href: 'https://github.com/wangyufeng0615/paradox-lore/blob/main/contributions/README.md', type: 'text/markdown' },
      ],
      describedby: [{ href: `${SITE}/llms.txt`, type: 'text/markdown' }],
      item: [
        { href: `${SITE}/en/`, type: 'text/markdown' },
        { href: `${SITE}/zh/`, type: 'text/markdown' },
        { href: `${SITE}/en/eu5/`, type: 'text/markdown' },
        { href: `${SITE}/zh/eu5/`, type: 'text/markdown' },
        { href: `${SITE}/en/eu5/list/event.md`, type: 'text/markdown' },
        { href: `${SITE}/zh/eu5/list/event.md`, type: 'text/markdown' },
        { href: `${SITE}/en/eu4/`, type: 'text/markdown' },
        { href: `${SITE}/en/ck3/`, type: 'text/markdown' },
        { href: `${SITE}/en/ck3/list/event.md`, type: 'text/markdown' },
        { href: `${SITE}/zh/ck3/list/event.md`, type: 'text/markdown' },
        { href: `${SITE}/en/v3/`, type: 'text/markdown' },
        { href: `${SITE}/en/changelog.md`, type: 'text/markdown' },
        { href: `${SITE}/zh/changelog.md`, type: 'text/markdown' },
        { href: `${SITE}/en/community.md`, type: 'text/markdown' },
        { href: `${SITE}/zh/community.md`, type: 'text/markdown' },
        { href: `${SITE}/sitemap.xml`, type: 'application/xml' },
      ],
    },
  ],
}, null, 2)

function wantsMarkdown(req) {
  const a = (req.headers.get('Accept') || '').toLowerCase()
  if (!a.includes('text/markdown')) return false
  if (!a.includes('text/html')) return true
  return a.indexOf('text/markdown') < a.indexOf('text/html')
}

function legacyEu5EventRedirectPath(lang, rawSeg, search = '') {
  const decoded = safeDecode(rawSeg)
  const isMd = decoded.endsWith('.md')
  const baseId = isMd ? decoded.slice(0, -3) : decoded
  if (!baseId.startsWith('he_') || !ID_RE.test(baseId)) return null
  return `/${lang}/eu5/event/${encodeURIComponent(`m${baseId}`)}${isMd ? '.md' : ''}${search}`
}

function redirect301(location) {
  return new Response(null, {
    status: 301,
    headers: headers({ Location: location, 'Cache-Control': REDIR_CC }),
  })
}

function html(body, status = 200, { lang = 'zh', cache = true, varyAccept = false, extraLinks = [] } = {}) {
  const info = LANG_MAP[lang] || LANG_MAP.en
  const extra = {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Language': info.bcp47,
    'Cache-Control': cache ? PAGE_CC : 'no-store',
    'Content-Signal': CONTENT_SIGNAL,
    Link: [...DISCOVERY_LINKS, ...extraLinks].join(', '),
  }
  if (cache) extra.ETag = PAGE_ETAG
  if (varyAccept) extra.Vary = 'Accept'
  return new Response(body, { status, headers: headers(extra) })
}

export function estimateMarkdownTokens(body) {
  const str = String(body || '')
  if (!str) return 1
  const cjk = (str.match(/[\u3000-\u303f\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\uff00-\uffef]/g) || []).length
  const other = str.length - cjk
  return Math.max(1, Math.round(cjk * 1.1 + other / 4))
}

function markdownResponse(body, lang, canonicalPath, vary = 'Accept') {
  const info = LANG_MAP[lang] || LANG_MAP.en
  return new Response(body, {
    status: 200,
    headers: headers({
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': PAGE_CC,
      ETag: PAGE_ETAG,
      Vary: vary,
      'Content-Language': info.bcp47,
      'Content-Signal': CONTENT_SIGNAL,
      Link: [`<${SITE}${canonicalPath}>; rel="canonical"`, ...DISCOVERY_LINKS].join(', '),
      'X-Robots-Tag': 'noindex',
      'x-markdown-tokens': String(estimateMarkdownTokens(body)),
    }),
  })
}

function fragJson(payload, status = 200) {
  const extra = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': status === 200 ? PAGE_CC : 'no-store',
    'X-Robots-Tag': 'noindex',
  }
  if (status === 200) extra.ETag = PAGE_ETAG
  return new Response(JSON.stringify(payload), { status, headers: headers(extra) })
}

function negotiateLang(req) {
  const cookie = (req.headers.get('Cookie') || '').match(/(?:^|;\s*)lang=([a-z]{2})\b/)?.[1]
  if (cookie && LANG_SET.has(cookie)) return cookie
  const accept = (req.headers.get('Accept-Language') || '').toLowerCase()
  for (const part of accept.split(',')) {
    const tag = part.trim().split(';')[0]
    if (!tag) continue
    if (tag.startsWith('zh')) return 'zh'
    const base = tag.split('-')[0]
    if (LANG_SET.has(base)) return base
  }
  return 'en'
}

// 没带语言段或写法不规范的路径（/v3/、/EN/v3/、/zh-CN/ck3/、/location/x）：按浏览器语言补成 /{lang}/...
const GAME_ALIAS = { victoria3: 'v3', vic3: 'v3', 'victoria-3': 'v3', crusaderkings3: 'ck3', 'crusader-kings-3': 'ck3', eu: 'eu5' }
function langAlias(seg) {
  const s = seg.toLowerCase()
  if (LANG_SET.has(s)) return s
  if (/^zh(?:[-_].+)?$/.test(s)) return 'zh'
  const base = s.split(/[-_]/)[0]
  return s.includes('-') || s.includes('_') ? (LANG_SET.has(base) ? base : null) : null
}
function canonicalPath(segs, req) {
  if (!segs.length) return null
  const first = langAlias(segs[0])
  if (first && first !== segs[0]) return { path: [first, ...segs.slice(1)], negotiated: false }
  if (first) return null
  const head = segs[0].toLowerCase()
  const game = GAME_ALIAS[head] || head
  if (GAME_LIST.includes(game) || game === 'changelog' || game === 'community') {
    return { path: [negotiateLang(req), game, ...segs.slice(1)], negotiated: true }
  }
  if (EU5_KINDS.has(head) || head === 'map' || head === 'list') {
    return { path: [negotiateLang(req), 'eu5', ...segs], negotiated: true }
  }
  return null
}

const pickPair = (en, zh, lang) => (lang === 'zh' ? (zh || en || '') : (en || zh || ''))

function targetHref(lang, game, target) {
  if (!target) return ''
  if (target.startsWith('http')) return target
  if (/^(eu5|eu4|ck3|v3)\//.test(target)) return `/${lang}/${target}`
  const pref = GAMES[game]?.prefix || ''
  return `/${lang}/${pref}${target}`
}

function summary(text, max = 160) {
  const s = stripLinks(text || '').replace(/\s+/g, ' ').trim()
  if (s.length <= max) return s
  const cut = s.slice(0, max)
  const sent = Math.max(cut.lastIndexOf('。'), cut.lastIndexOf('. '))
  if (sent >= max * 0.55) return cut.slice(0, sent + 1).trim()
  const sp = cut.lastIndexOf(' ')
  return `${(sp > max * 0.6 ? cut.slice(0, sp) : cut).trim()}…`
}

let shellCache
async function shell(env, origin) {
  if (!shellCache) {
    const r = await env.ASSETS.fetch(new Request(`${origin}/shell.html`))
    shellCache = await r.text()
  }
  return shellCache
}

const SHARD_LRU = new Map()
const MAX_SHARD_LRU = 48

async function fetchJson(env, origin, rel) {
  if (SHARD_LRU.has(rel)) {
    const val = SHARD_LRU.get(rel)
    SHARD_LRU.delete(rel)
    SHARD_LRU.set(rel, val)
    return val
  }
  const r = await env.ASSETS.fetch(new Request(`${origin}${BUILD.data}/${rel}`))
  if (!r.ok) return null
  const data = await r.json()
  if (rel.startsWith('m/') || rel.startsWith('tx/') || rel.startsWith('portal/') || rel.startsWith('fixes/')) {
    SHARD_LRU.set(rel, data)
    if (SHARD_LRU.size > MAX_SHARD_LRU) SHARD_LRU.delete(SHARD_LRU.keys().next().value)
  }
  return data
}

async function entryData(env, origin, game, kind, id, lang) {
  const bucket = bucketOf(game, kind)
  const key = entryKey(game, kind, id)
  const h = fnv(key)
  const msCount = BUILD.metaShards[`${game}:${bucket}`]
  if (!msCount) return null
  const eff = effectiveLang(game, lang)
  const tsCount = BUILD.txShards[`${game}:${eff}:${bucket}`]
  if (!tsCount) return null
  const mFile = `m/${game}/${bucket}/${String(h % msCount).padStart(3, '0')}.json`
  const tFile = `tx/${game}/${eff}/${bucket}/${String(h % tsCount).padStart(3, '0')}.json`
  const [mShard, tShard] = await Promise.all([fetchJson(env, origin, mFile), fetchJson(env, origin, tFile)])
  const meta = mShard?.[key]
  const tx = tShard?.[key]
  if (!meta) return null
  const name = tx?.[0] || pickPair(meta.n?.en, meta.n?.zh, lang) || id
  const text = tx?.[1] || ''
  const evExtra = tx?.[2] || null
  return { meta, name, text, evExtra, effLang: eff, isFallback: eff !== lang }
}

function langSwitcherHtml(lang, pathWithoutLang) {
  const opts = LANGS.map((l) => `<option value="${l.code}"${l.code === lang ? ' selected' : ''}>${esc(l.native)}</option>`).join('')
  return `<select id="lang-sel" aria-label="Language" data-rest="${esc(pathWithoutLang)}">${opts}</select>`
}

function headerHtml(lang, activeGame, activeSection, pathWithoutLang) {
  const t = ui(lang)
  const gameTabs = GAME_LIST.map((g) => {
    const cls = g === activeGame ? ' class="on"' : ''
    return `<a href="${gameHomePath(lang, g)}" data-game-tab="${g}"${cls}>${esc(gameShort(g, lang))}</a>`
  }).join('')
  const curGame = activeGame || 'eu5'
  const idxUrl = listPath(lang, curGame, GAMES[curGame].defaultKind)
  const randTarget = activeGame || 'all'
  const randHref = activeGame ? `${gameHomePath(lang, activeGame)}#random` : `/${lang}/#random`
  return `<div class="top-in">`
    + `<a id="brand" href="/${lang}/">${esc(t.site)}</a>`
    + `<nav id="games" aria-label="Games">${gameTabs}</nav>`
    + `<nav id="nav">`
    + `<a id="nav-list" href="${idxUrl}"${activeSection === 'list' ? ' class="on"' : ''}>${esc(t.list)}</a>`
    + `<a id="nav-rand" href="${randHref}" data-random="${randTarget}">${esc(t.random)}</a>`
    + `<a id="nav-cl" href="/${lang}/changelog"${activeSection === 'changelog' ? ' class="on"' : ''}>${esc(t.changelog)}</a>`
    + `<a id="nav-comm" href="/${lang}/community"${activeSection === 'community' ? ' class="on"' : ''}>${esc(communityUi(lang).nav)}</a>`
    + `</nav>`
    + `<div class="search" role="search"><input id="q" type="search" autocomplete="off" spellcheck="false" placeholder="${esc(t.search)}" aria-label="${esc(t.search)}" /><div id="results" hidden></div></div>`
    + `<a id="contact-mail" href="mailto:alanwang424@gmail.com">alanwang424@gmail.com</a>`
    + langSwitcherHtml(lang, pathWithoutLang)
    + `</div>`
}

function eu5MapPreloads(lang) {
  const lblLang = lang === 'zh' ? 'zh' : 'en'
  return [
    `<link rel="modulepreload" href="${BUILD.map.app}" fetchpriority="high" />`,
    ...BUILD.map.preloads.map((href) => `<link rel="modulepreload" href="${href}" />`),
    `<link rel="preload" as="fetch" href="${BUILD.data}/labels.${lblLang}.json" crossorigin />`,
    ...(lang !== 'zh' && lang !== 'ja' && lang !== 'ko' ? ['<link rel="preload" as="fetch" href="/glyphs/Noto%20Sans%20Medium/0-255.pbf" crossorigin />'] : []),
  ].join('')
}

function fill(tpl, { lang, game = '', activeSection = '', path, title, head = '', page = '', inline = false }) {
  const info = LANG_MAP[lang] || LANG_MAP.en
  const rest = path.replace(/^\/[a-z]{2}/, '') || '/'
  const preloadTags = inline ? eu5MapPreloads(lang) : `<link rel="modulepreload" href="${BUILD.map.app}" />`
  let out = tpl
    .replace(/<html lang="[^"]*">/, `<html lang="${info.bcp47}" data-lang="${lang}" data-game="${game}" data-data="${BUILD.data}" data-build="${BUILD.id}" data-app="${BUILD.map.app}" data-preload="${BUILD.map.preloads.join(',')}">`)
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>${head}${preloadTags}`)
    .replace(BUILD.map.sheetTag, `<style>${BUILD.map.css}</style>`)
    .replace(/<header id="top">[\s\S]*?<\/header>/, `<header id="top">${headerHtml(lang, game, activeSection, rest)}</header>`)
    .replace('<main id="page" class="page"></main>', `<main id="page" class="page">${page}</main>`)
  if (inline) {
    out = out
      .replace(BUILD.map.appTag, '')
      .replace('</body>', `<script>${BUILD.map.startup}</script></body>`)
  }
  return out
}

function homeJsonLd(lang, desc) {
  const info = LANG_MAP[lang] || LANG_MAP.en
  const names = [...new Set(LANGS.map((l) => ui(l.code).site))]
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite', '@id': `${SITE}/#website`, url: `${SITE}/${lang}/`, name: ui(lang).site,
        alternateName: names.filter((n) => n !== ui(lang).site), description: desc, inLanguage: info.bcp47,
        author: AUTHOR, publisher: PUBLISHER, about: GAME_LIST.map((g) => GAME_SCHEMA[g]),
      },
    ],
  }
}

function headTags({ lang, title, desc, path, game = null, ld = null, md = null, ogType = null, ogImage = null, preloadImage = null, noindex = false, canonicalPath: canonOverride = null, altLangs: altOverride = null }) {
  const info = LANG_MAP[lang] || LANG_MAP.en
  const t = ui(lang)
  const rest = path.replace(/^\/[a-z]{2}/, '') || '/'
  const eff = game ? effectiveLang(game, lang) : lang
  const isNoindex = noindex || Boolean(game && eff !== lang)
  const canonicalPath = canonOverride || (game && eff !== lang ? `/${eff}${rest}` : path)
  const canonical = `${SITE}${canonicalPath}`
  const altLangs = altOverride || (game ? GAME_LANGS[game] : LANG_CODES)
  const alts = isNoindex ? '' : altLangs.map((l) => `<link rel="alternate" hreflang="${LANG_MAP[l].bcp47}" href="${SITE}/${l}${rest}" />`).join('')
  const xdef = isNoindex ? '' : `<link rel="alternate" hreflang="x-default" href="${SITE}/en${rest}" />`
  const imgUrl = ogImage?.url || `${SITE}/og.jpg`
  const imgType = ogImage?.type || (imgUrl.endsWith('.webp') ? 'image/webp' : 'image/jpeg')
  const imgW = ogImage?.width || 1200
  const imgH = ogImage?.height || 630
  const imgAlt = ogImage?.alt || t.site
  const og = [
    `<meta name="description" content="${esc(desc)}" />`,
    `<link rel="canonical" href="${canonical}" />`,
    ...(alts ? [alts, xdef] : []),
    `<meta property="og:type" content="${ogType || (ld ? 'article' : 'website')}" />`,
    `<meta property="og:site_name" content="${esc(t.site)}" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(desc)}" />`,
    `<meta property="og:url" content="${canonical}" />`,
    `<meta property="og:image" content="${esc(imgUrl)}" />`,
    `<meta property="og:image:type" content="${esc(imgType)}" />`,
    `<meta property="og:image:width" content="${imgW}" />`,
    `<meta property="og:image:height" content="${imgH}" />`,
    `<meta property="og:image:alt" content="${esc(imgAlt)}" />`,
    `<meta property="og:locale" content="${info.locale}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(title)}" />`,
    `<meta name="twitter:description" content="${esc(desc)}" />`,
    `<meta name="twitter:image" content="${esc(imgUrl)}" />`,
    `<meta name="twitter:image:alt" content="${esc(imgAlt)}" />`,
  ]
  if (preloadImage) og.push(`<link rel="preload" as="image" href="${esc(preloadImage)}" fetchpriority="high" />`)
  if (isNoindex) og.push('<meta name="robots" content="noindex, follow" />')
  if (md) og.push(`<link rel="alternate" type="text/markdown" href="${SITE}${md}" />`)
  if (ld) og.push(`<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`)
  return og.join('')
}

function fallbackBannerHtml(game, lang) {
  const t = ui(lang)
  const avail = GAME_LANGS[game].map((l) => LANG_MAP[l].native).join(' · ')
  return `<div class="lang-note">${esc(t.fallbackNotice(avail))}</div>`
}

function staticLocatorHtml(geo, lang, kind, id, name) {
  if (!Array.isArray(geo) || geo.length !== 2) return ''
  const [lat, lon] = geo
  const clampedLat = Math.max(-80, Math.min(80, lat))
  const u = ((lon + 180) / 360)
  const v = (1 - Math.asinh(Math.tan(clampedLat * Math.PI / 180)) / Math.PI) / 2
  const size = 768
  const bx = Math.round(138 - u * size)
  const by = Math.round(78 - v * size)
  return `<a class="loc-mini" rel="nofollow" href="/${lang}/eu5/map/${kind}/${encodeURIComponent(id)}" title="${esc(name)}" style="background-image:url(${BUILD.data}/overview.webp);background-size:${size}px ${size}px;background-position:${bx}px ${by}px"><span class="loc-pin"></span></a>`
}

function sourceOf(s) {
  const url = typeof s === 'string' ? s : s?.url
  if (!url || !/^https?:\/\//.test(url)) return null
  let host = ''
  try { host = new URL(url).hostname.replace(/^www\./, '') } catch { return null }
  let title = typeof s === 'string' ? '' : (s.title || '').trim()
  if (!title) {
    const raw = url.split(/[?#]/)[0].replace(/\/+$/, '').split('/').pop() || ''
    let last = raw
    try { last = decodeURIComponent(raw) } catch { /* keep raw */ }
    title = last.replace(/_/g, ' ').trim()
  }
  if (title && !/[^\x00-\x7f]/.test(title) && !/\s/.test(title)) {
    if (/\d/.test(title)) {
      title = title.replace(/\.(pdf|html?|php|aspx?)$/i, '').replace(/[-_+.]+/g, ' ').trim()
      if (!/(^|\s)[A-Za-z]{4,}(?=\s|$)/.test(title)) title = ''
    } else if (title === title.toLowerCase() && /[-_]/.test(title)) {
      title = title.replace(/\.(pdf|html?|php|aspx?)$/i, '').replace(/[-_]+/g, ' ').trim()
    }
  }
  if (!title || title === host) title = host
  return { url, title, host }
}

const colon = (lang) => (lang === 'zh' || lang === 'ja' ? '：' : ': ')

function articleHtml(entry, game, kind, id, lang) {
  const { meta, name, text, evExtra, isFallback } = entry
  const t = ui(lang)
  const kName = kindLabel(kind, lang)
  const gHome = gameHomePath(lang, game)
  const crumbs = [`<a href="${gHome}">${esc(gameName(game, lang))}</a>`, `<a href="${listPath(lang, game, kind)}">${esc(kName)}</a>`]
  const cList = (lang === 'zh' ? meta.c?.zh : meta.c?.en) || []
  for (const c of cList) crumbs.push(`<span>${esc(c)}</span>`)

  const otherName = lang === 'zh' ? (meta.n?.en !== name ? meta.n?.en : '') : (meta.n?.zh !== name ? meta.n?.zh : '')
  const sub = otherName ? `<div class="sub">${esc(otherName)}</div>` : ''

  const rows = (meta.f || []).map(([fk, target, enV, zhV]) => {
    const label = fieldLabel(fk, lang)
    const val = pickPair(enV, zhV, lang)
    let cell
    if (!target) cell = esc(val)
    else if (/^https?:\/\//i.test(target)) cell = `<a href="${esc(target)}" target="_blank" rel="noopener">${esc(val)}</a>`
    else cell = `<a href="${targetHref(lang, game, target)}">${esc(val)}</a>`
    return `<tr><th>${esc(label)}</th><td>${cell}</td></tr>`
  }).join('')

  const locator = (game === 'eu5' && meta.g) ? staticLocatorHtml(meta.g, lang, kind, id, name) : ''
  const onMap = (game === 'eu5' && ['location', 'country', 'culture', 'religion'].includes(kind))
    ? `<div class="ib-act"><a rel="nofollow" href="/${lang}/eu5/map/${kind}/${encodeURIComponent(id)}">${esc(t.onMap)}</a></div>`
    : ''
  const infobox = (rows || locator || onMap)
    ? `<aside class="infobox"><div class="ib-title">${esc(name)}</div>${locator}${rows ? `<table>${rows}</table>` : ''}${onMap}</aside>`
    : ''

  let evBanner = ''
  if (kind === 'event' && meta.art) {
    const cap = evExtra?.a || ''
    const srcLink = (meta.art_url && /^https?:\/\//i.test(meta.art_url)) ? ` <a class="ev-art-src" href="${esc(meta.art_url)}" target="_blank" rel="noopener">${esc(t.evArtSource || 'Artwork archive')} ↗</a>` : ''
    evBanner = `<figure class="ev-art">`
      + `<img src="${BUILD.data}/art/${encodeURIComponent(meta.art)}.webp" width="800" height="320" alt="${esc(cap || name)}" decoding="async" fetchpriority="high" />`
      + (cap ? `<figcaption>${esc(cap)}${srcLink}</figcaption>` : '')
      + `</figure>`
  }
  const evHist = (kind === 'event' && evExtra?.h)
    ? `<section class="ev-hist"><h2>${esc(t.evHistorical || (lang === 'zh' ? '史实背景' : 'Historical Context'))}</h2>${paras(evExtra.h).map((p) => `<p>${renderRichText(p, lang, game)}</p>`).join('')}</section>`
    : ''
  const evOpts = (kind === 'event' && evExtra?.o?.length)
    ? `<section class="ev-opts"><h2>${esc(t.evChoices || (lang === 'zh' ? '事件抉择' : 'Event Choices'))}</h2><ul>${evExtra.o.map(([lbl, isH, flv]) => `<li${isH ? ' class="is-hist"' : ''}><div class="ev-opt-main"><span>${esc(lbl)}</span>${flv ? `<p class="ev-opt-flv">${esc(flv)}</p>` : ''}</div>${isH ? `<em class="ev-hbadge">${esc(t.evHistBadge || (lang === 'zh' ? '史实选项' : 'Historical'))}</em>` : ''}</li>`).join('')}</ul></section>`
    : ''
  const body = evBanner + paras(text).map((p) => `<p>${renderRichText(p, lang, game)}</p>`).join('') + evHist + evOpts

  const rels = (meta.r || []).map(([rkey, items]) => {
    if (!items?.length) return ''
    const heading = relLabel(rkey, lang)
    const lis = items.map(([target, enV, zhV]) => {
      const lbl = pickPair(enV, zhV, lang)
      return target ? `<li><a href="${targetHref(lang, game, target)}">${esc(lbl)}</a></li>` : `<li>${esc(lbl)}</li>`
    }).join('')
    if (items.length > 60) {
      return `<details class="rel-more"><summary><h2>${esc(heading)}<span class="n">${items.length}</span></h2></summary><ul class="cols">${lis}</ul></details>`
    }
    return `<h2>${esc(heading)}</h2><ul class="cols">${lis}</ul>`
  }).join('')

  const comm = meta.cr?.length
    ? `<h2><a class="sec-link" href="${communityPath(lang)}">${esc(t.community)}</a></h2><ul class="src">${meta.cr.map((c) => `<li><strong>${(c.url && /^https?:\/\//i.test(c.url)) ? `<a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.name)}</a>` : esc(c.name)}</strong> (${esc(c.version)})${colon(lang)}${esc(pickPair(c.text?.en, c.text?.zh, lang))}</li>`).join('')}</ul>`
    : ''

  const srcList = (meta.s || []).map(sourceOf).filter(Boolean)
  const sources = srcList.length
    ? `<h2>${esc(t.sources)}</h2><ol class="src">${srcList.map((x) => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a>${x.title !== x.host ? ` <span class="src-host">${esc(x.host)}</span>` : ''}</li>`).join('')}</ol>`
    : ''

  const modId = meta.mod
  const mTitle = modName(modId, lang)
  const wsUrl = `https://steamcommunity.com/sharedfiles/filedetails/?id=${modId}`
  const collLink = game === 'eu5'
    ? ` · <a href="https://steamcommunity.com/sharedfiles/filedetails/?id=${GAMES.eu5.collection}" target="_blank" rel="noopener">${esc(t.collection)}</a>`
    : ''
  const penIcon = '<svg class="cta-ico" viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 3.5a2.1 2.1 0 0 1 3 3L7.5 15.5l-4 1 1-4 9-9Z"/></svg>'
  const botIcon = '<svg class="cta-ico" viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="6.5" width="13" height="9.5" rx="2.5"/><path d="M10 3v3.5M7.5 11.2h.01M12.5 11.2h.01M7.5 13.8c.7.6 1.5.9 2.5.9s1.8-.3 2.5-.9"/></svg>'
  const linkIcon = '<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.5 11.5a3.5 3.5 0 0 0 5 0l2-2a3.5 3.5 0 0 0-5-5l-1 1"/><path d="M11.5 8.5a3.5 3.5 0 0 0-5 0l-2 2a3.5 3.5 0 0 0 5 5l1-1"/></svg>'
  const sparkleIcon = '<svg class="en-ico" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2.5l1.7 4.3 4.3 1.7-4.3 1.7L10 14.5l-1.7-4.3L4 8.5l4.3-1.7L10 2.5Z"/><path d="M15.8 13.2l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8Z"/></svg>'
  const editMetaJson = JSON.stringify({
    game, kind, id, lang, effLang: entry.effLang || lang, isFallback: Boolean(isFallback),
    name, mod: String(modId || ''), repo: MODS[modId]?.repo || '', ver: MODS[modId]?.ver || '',
  }).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')
  const notice = `<aside class="edit-notice" role="note">`
    + `<div class="en-body">${sparkleIcon}<p>${esc(t.editNotice)}</p></div>`
    + `<div class="en-actions">`
    + `<button type="button" class="edit-cta" data-open-edit>${penIcon}<span>${esc(t.editEntryBtn)}</span></button>`
    + `<button type="button" class="en-btn agent" data-open-edit="agent">${botIcon}<span>${esc(t.editAgentBtn)}</span></button>`
    + `<a class="en-link" href="${wsUrl}" target="_blank" rel="noopener">${esc(t.editNoticeBtn)} ↗</a>`
    + `</div>`
    + `</aside>`
    + `<script type="application/json" id="entry-edit-data">${editMetaJson}</script>`
  const foot = `<footer class="art-foot">${esc(t.from)}${colon(lang)}<strong>${esc(mTitle)}</strong> · <a href="${wsUrl}" target="_blank" rel="noopener">${esc(t.workshop)}</a>${collLink}</footer>`
  const eventSteamCta = (kind === 'event' && EVENT_MOD_IDS[game]) ? steamSubscribeCtaHtml(modId || EVENT_MOD_IDS[game], lang) : ''
  const headBar = `<div class="art-head">`
    + `<div class="art-title"><h1>${esc(name)}</h1>${sub}</div>`
    + `<div class="art-act">`
    + eventSteamCta
    + `<button type="button" class="edit-cta" data-open-edit>${penIcon}<span>${esc(t.editEntryBtn)}</span></button>`
    + `<button type="button" class="share-btn" data-copy-link title="${esc(t.editCopyLink)}" aria-label="${esc(t.editCopyLink)}">${linkIcon}</button>`
    + `</div></div>`

  return `<article class="article">`
    + `<nav class="crumbs" aria-label="breadcrumb">${crumbs.join('')}</nav>`
    + headBar
    + (isFallback ? fallbackBannerHtml(game, lang) : '')
    + `<div class="art">${infobox}<div class="text">${body}${rels}${comm}${sources}</div></div>`
    + notice
    + foot
    + `</article>`
}

export function articleMarkdown(entry, game, kind, id, lang) {
  const { meta, name, text, evExtra } = entry
  const t = ui(lang)
  const canonUrl = `${SITE}${entryPath(lang, game, kind, id)}`
  const lines = [`# ${name}`, '']
  const otherName = lang === 'zh' ? meta.n?.en : meta.n?.zh
  if (otherName && otherName !== name) lines.push(`*${otherName}*`, '')
  lines.push(`- ${gameName(game, lang)} / ${kindLabel(kind, lang)}`)
  lines.push(`- **Canonical**: ${canonUrl}`)
  if (meta.wd) lines.push(`- **Wikidata**: https://www.wikidata.org/wiki/${meta.wd}`)
  for (const [fk, target, enV, zhV] of meta.f || []) {
    const val = pickPair(enV, zhV, lang)
    if (target && !/^https?:\/\//i.test(target)) {
      lines.push(`- **${fieldLabel(fk, lang)}**: [${val}](${SITE}${targetHref(lang, game, target)})`)
    } else {
      lines.push(`- **${fieldLabel(fk, lang)}**: ${val}`)
    }
  }
  if (kind === 'event' && meta.art) {
    lines.push(`- **Artwork Image**: ${SITE}${BUILD.data}/art/${encodeURIComponent(meta.art)}.webp`)
    if (meta.art_url && /^https?:\/\//i.test(meta.art_url)) {
      lines.push(`- **Artwork Archive**: ${meta.art_url}`)
    }
  }
  lines.push('', markdownLinks(text, lang, game), '')
  if (evExtra?.h) {
    lines.push(`## ${t.evHistorical || 'Historical Context'}`, '', markdownLinks(evExtra.h, lang, game), '')
  }
  if (evExtra?.a) {
    lines.push(`> ${evExtra.a}`, '')
  }
  if (evExtra?.o?.length) {
    lines.push(`## ${t.evChoices || 'Event Choices'}`, '')
    for (const [lbl, isH, flv] of evExtra.o) {
      lines.push(flv ? `- ${lbl}${isH ? ' *(historical)*' : ''} — *${flv}*` : `- ${lbl}${isH ? ' *(historical)*' : ''}`)
    }
    lines.push('')
  }
  const relGroups = (meta.r || []).filter(([, items]) => items?.length)
  if (relGroups.length) {
    for (const [rkey, items] of relGroups) {
      lines.push(`## ${relLabel(rkey, lang)} (${items.length})`, '')
      const shown = items.slice(0, 30)
      for (const [target, enV, zhV] of shown) {
        const lbl = pickPair(enV, zhV, lang).replace(/[\[\]]/g, '')
        if (target && !/^https?:\/\//i.test(target)) {
          lines.push(`- [${lbl}](${SITE}${targetHref(lang, game, target)})`)
        } else {
          lines.push(`- ${lbl}`)
        }
      }
      if (items.length > shown.length) {
        lines.push(`- *(+${items.length - shown.length} more on ${canonUrl})*`)
      }
      lines.push('')
    }
  }
  const srcList = (meta.s || []).map(sourceOf).filter(Boolean)
  if (srcList.length) {
    lines.push(`## ${t.sources}`, '')
    for (const x of srcList) lines.push(`- [${x.title.replace(/[\[\]]/g, '')}](${x.url})`)
    lines.push('')
  }
  lines.push(
    '---',
    `${t.from}${colon(lang)}${modName(meta.mod, lang)} (https://steamcommunity.com/sharedfiles/filedetails/?id=${meta.mod})`,
    `Contribute / Edit (Humans & AI Agents): Edit directly at ${canonUrl} or submit a PR via https://github.com/wangyufeng0615/paradox-lore/blob/main/contributions/README.md (reviewed by the site owner).`,
  )
  return lines.join('\n')
}

function articleJsonLd(entry, game, kind, id, lang, url, desc) {
  const { meta, name } = entry
  const info = LANG_MAP[lang] || LANG_MAP.en
  const gHome = `${SITE}${gameHomePath(lang, game)}`
  const crumbs = [
    { '@type': 'ListItem', position: 1, name: gameName(game, lang), item: gHome },
    { '@type': 'ListItem', position: 2, name: kindLabel(kind, lang), item: `${SITE}${listPath(lang, game, kind)}` },
    { '@type': 'ListItem', position: 3, name, item: url },
  ]
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article', headline: name, description: desc, url, inLanguage: info.bcp47,
        mainEntityOfPage: { '@type': 'WebPage', '@id': url },
        image: eventOgImage(entry, game, kind, lang)?.url || `${SITE}/og.jpg`, author: AUTHOR, publisher: PUBLISHER,
        about: meta.wd
          ? [GAME_SCHEMA[game], { '@type': 'Thing', name, sameAs: `https://www.wikidata.org/wiki/${meta.wd}` }]
          : GAME_SCHEMA[game],
        isPartOf: { '@type': 'WebSite', '@id': `${SITE}/#website`, name: ui(lang).site, url: `${SITE}/${lang}/` },
        keywords: [gameName(game, lang), kindLabel(kind, lang), ...((lang === 'zh' ? meta.c?.zh : meta.c?.en) || [])].filter(Boolean),
        ...(meta.s?.length ? { citation: meta.s.map(sourceOf).filter(Boolean).slice(0, 10).map((x) => x.url) } : {}),
      },
      { '@type': 'BreadcrumbList', itemListElement: crumbs },
    ],
  }
}

function portalJsonLd(game, lang, title, desc, total) {
  const info = LANG_MAP[lang] || LANG_MAP.en
  const gHome = `${SITE}${gameHomePath(lang, game)}`
  const modId = GAMES[game].collection || GAMES[game].mods[0]
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage', name: title, description: desc, url: gHome, inLanguage: info.bcp47,
        image: `${SITE}/og.jpg`, author: AUTHOR, about: GAME_SCHEMA[game],
        isPartOf: { '@type': 'WebSite', '@id': `${SITE}/#website`, name: ui(lang).site, url: `${SITE}/${lang}/` },
        mainEntity: { '@type': 'ItemList', numberOfItems: total },
        sameAs: `https://steamcommunity.com/sharedfiles/filedetails/?id=${modId}`,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: ui(lang).site, item: `${SITE}/${lang}/` },
          { '@type': 'ListItem', position: 2, name: gameName(game, lang), item: gHome },
        ],
      },
    ],
  }
}

function listJsonLd(game, kind, lang, title, desc, total, path, imageUrl = null) {
  const info = LANG_MAP[lang] || LANG_MAP.en
  const gHome = `${SITE}${gameHomePath(lang, game)}`
  const url = `${SITE}${path}`
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage', name: title, description: desc, url, inLanguage: info.bcp47,
        image: imageUrl || `${SITE}/og.jpg`,
        author: AUTHOR, about: GAME_SCHEMA[game],
        isPartOf: { '@type': 'WebSite', '@id': `${SITE}/#website`, name: ui(lang).site, url: `${SITE}/${lang}/` },
        mainEntity: { '@type': 'ItemList', numberOfItems: total },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: gameName(game, lang), item: gHome },
          { '@type': 'ListItem', position: 2, name: kindLabel(kind, lang), item: url },
        ],
      },
    ],
  }
}

function changelogJsonLd(lang, title, desc, total) {
  const info = LANG_MAP[lang] || LANG_MAP.en
  const url = `${SITE}/${lang}/changelog`
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage', name: title, description: desc, url, inLanguage: info.bcp47,
        author: AUTHOR, publisher: PUBLISHER,
        isPartOf: { '@type': 'WebSite', '@id': `${SITE}/#website`, name: ui(lang).site, url: `${SITE}/${lang}/` },
        mainEntity: { '@type': 'ItemList', numberOfItems: total },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: ui(lang).site, item: `${SITE}/${lang}/` },
          { '@type': 'ListItem', position: 2, name: ui(lang).changelog, item: url },
        ],
      },
    ],
  }
}

function hubMarkdown(lang) {
  const t = ui(lang)
  const lines = [`# ${t.site}`, '', t.siteDesc, '', `Total entries: ${BUILD.total.toLocaleString('en-US')}`, '']
  for (const gid of GAME_LIST) {
    const g = GAMES[gid]
    const info = BUILD.games[gid]
    lines.push(`## ${gameName(gid, lang)} (${info.total.toLocaleString('en-US')})`, '')
    lines.push(`- Home: ${SITE}${gameHomePath(lang, gid)}`)
    lines.push(`- Index: ${SITE}${listPath(lang, gid, g.defaultKind)}`)
    for (const mid of g.mods) {
      lines.push(`- Mod: ${modName(mid, lang)} (https://steamcommunity.com/sharedfiles/filedetails/?id=${mid})`)
    }
    lines.push('')
  }
  lines.push(`- Changelog: ${SITE}/${lang}/changelog`, `- AI Agent Guide: ${SITE}/llms.txt`)
  return lines.join('\n')
}

function portalMarkdown(game, portalData, lang) {
  const t = ui(lang)
  const g = GAMES[game]
  const info = BUILD.games[game]
  const lines = [
    `# ${gameName(game, lang)}`,
    '',
    game === 'eu5' ? t.eu5Lead(info.total) : t.portalLead(gameName(game, lang), info.total, GAME_LANGS[game].length),
    '',
    '## Categories',
    '',
  ]
  for (const k of gameKinds(game, BUILD.games)) {
    const cnt = info.counts[k]
    if (!cnt) continue
    lines.push(`- [${kindLabel(k, lang)}](${SITE}${listPath(lang, game, k)}) (${cnt.toLocaleString('en-US')})`)
    const feats = portalData?.featured?.[k] || []
    if (feats.length) {
      const fLinks = feats.slice(0, 6).map(([eid, enN, zhN]) => `[${pickPair(enN, zhN, lang)}](${SITE}${entryPath(lang, game, k, eid)})`).join(', ')
      lines.push(`  - Featured: ${fLinks}`)
    }
  }
  lines.push('', '## Mods on Steam Workshop', '')
  for (const mid of g.mods) {
    lines.push(`- ${modName(mid, lang)}: https://steamcommunity.com/sharedfiles/filedetails/?id=${mid}`)
  }
  return lines.join('\n')
}

// 四作总门户首页（/{lang}/）：轻量极速、对称布局、让版式本身说明一切
function contribStripHtml(lang, compact = false) {
  const t = ui(lang)
  const ico = '<svg class="cs-ico" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 3.5a2.1 2.1 0 0 1 3 3L7.5 15.5l-4 1 1-4 9-9Z"/></svg>'
  return `<aside class="contrib-strip${compact ? ' compact' : ''}" role="note">`
    + `<div class="cs-main">${ico}<p>${esc(t.hubContribText)}</p></div>`
    + `<div class="cs-links">`
    + `<a href="${communityPath(lang)}">${esc(communityUi(lang).title)}</a>`
    + `<a href="https://github.com/wangyufeng0615/paradox-lore/pulls" target="_blank" rel="noopener">${esc(t.hubContribLink)} ↗</a>`
    + `<a href="/llms.txt" target="_blank" rel="noopener">${esc(t.hubAgentLink)} ↗</a>`
    + `</div></aside>`
}

function hubHomeHtml(lang) {
  const t = ui(lang)
  const cards = GAME_LIST.map((gid) => {
    const g = GAMES[gid]
    const info = BUILD.games[gid]
    const homeUrl = gameHomePath(lang, gid)
    const listUrl = listPath(lang, gid, g.defaultKind)
    const primaryLabel = gid === 'eu5' ? (t.openMap || t.map) : (t.openPortal || t.browseAll)
    const modRows = g.mods.map((mid) => {
      const cnt = modCount(mid, BUILD.games, BUILD.fixes)
      const href = modPrimaryPath(lang, gid, mid, BUILD.games)
      return `<li><a href="${href}">${esc(modName(mid, lang))}</a>`
        + `<span class="gc-r"><span class="gc-n">${cnt.toLocaleString()}</span> · `
        + `<a href="https://steamcommunity.com/sharedfiles/filedetails/?id=${mid}" target="_blank" rel="noopener">${esc(t.workshop)}</a></span></li>`
    }).join('')
    const topKinds = gameKinds(gid, BUILD.games)
      .filter((k) => info.counts[k])
      .slice(0, 6)
      .map((k) => `<a href="${listPath(lang, gid, k)}">${esc(kindLabel(k, lang))}</a>`)
      .join('')
    return `<section class="gcard gcard-${gid}">`
      + `<header><h2><a href="${homeUrl}">${esc(gameName(gid, lang))}</a></h2>`
      + `<span class="gc-tot">${info.total.toLocaleString()}</span></header>`
      + `<div class="gc-act">`
      + `<a class="btn-primary" href="${homeUrl}">${esc(primaryLabel)}</a>`
      + `<a class="btn" href="${listUrl}">${esc(t.list)}</a>`
      + `<span class="gc-langs">${esc(t.langsN ? t.langsN(GAME_LANGS[gid].length) : `${GAME_LANGS[gid].length} ${t.supportedLangs}`)}</span>`
      + `</div>`
      + `<ul class="gc-mods">${modRows}</ul>`
      + `<div class="gc-kinds">${topKinds}</div>`
      + `</section>`
  }).join('')
  return `<article class="article hub-home">`
    + `<header class="hub-top"><h1>${esc(t.site)}</h1>`
    + `<div class="hub-stat">${BUILD.total.toLocaleString()} ${esc(t.entriesN)} · <a href="/${lang}/changelog">${esc(t.changelog)}</a> · <a href="${communityPath(lang)}">${esc(communityUi(lang).title)}</a></div></header>`
    + contribStripHtml(lang)
    + `<div class="game-grid">${cards}</div>`
    + `</article>`
}

function eu5HomeHtml(lang) {
  const t = ui(lang)
  const g = BUILD.games.eu5
  const modCards = GAMES.eu5.mods.map((mid) => {
    const cnt = modCount(mid, BUILD.games, BUILD.fixes)
    const href = modPrimaryPath(lang, 'eu5', mid, BUILD.games)
    const lbl = MODS[mid]?.showcase === 'fixes' ? fixUi(lang).browseFixes : t.list
    return `<div class="modcard"><div class="mc-h"><strong>${esc(modName(mid, lang))}</strong><span class="mc-n">${cnt.toLocaleString()}</span></div>`
      + `<div class="mc-links"><a href="${href}">${esc(lbl)}</a> · <a href="https://steamcommunity.com/sharedfiles/filedetails/?id=${mid}" target="_blank" rel="noopener">${esc(t.workshop)}</a></div></div>`
  }).join('')
  const otherGames = GAME_LIST.filter((x) => x !== 'eu5').map((gid) => {
    const cnt = BUILD.games[gid].total
    return `<a class="gpill" href="${gameHomePath(lang, gid)}"><strong>${esc(gameName(gid, lang))}</strong><span>${cnt.toLocaleString()}</span></a>`
  }).join('')
  const preview = `--world:url(data:image/webp;base64,${BUILD.map.image})`
  return `<div class="page mappage">`
    + `<div class="inspector"><div id="insp">`
    + `<h1 class="home-title">${esc(gameName('eu5', lang))}</h1>`
    + `<p class="lead">${esc(t.eu5Lead(g.total))}</p>`
    + `<div class="modcards">${modCards}</div>`
    + `<div class="coll-row"><a href="https://steamcommunity.com/sharedfiles/filedetails/?id=${GAMES.eu5.collection}" target="_blank" rel="noopener">${esc(t.collection)} ↗</a></div>`
    + contribStripHtml(lang, true)
    + `<div class="other-games">${otherGames}</div>`
    + `</div></div>`
    + `<div class="mapcol">`
    + `<div id="slot-map">`
    + `<div class="map-prog active" aria-hidden="true"></div>`
    + `<div class="map-preview" style="${preview}" tabindex="0" role="application" aria-label="${esc(t.map)}" data-details="${esc(t.mapDetails)}" data-detail-error="${esc(t.mapDetailError)}" data-finding="${esc(t.mapFinding)}" data-empty="${esc(t.mapEmpty)}" data-pick-error="${esc(t.mapPickError)}">`
    + `<div class="preview-pin" hidden></div>`
    + `<div class="map-zoom"><button type="button" data-zoom="0.5" aria-label="${esc(t.zoomIn)}">+</button><button type="button" data-zoom="-0.5" aria-label="${esc(t.zoomOut)}">−</button></div>`
    + `<div class="map-status" role="status" aria-live="polite"><span class="spin-inline"></span><span class="ms-t">${esc(t.mapLoading)}</span></div>`
    + `<div class="map-attr">${esc(t.coast)}</div>`
    + `</div>`
    + `<div class="map-busy" hidden role="status"><span class="spin-inline"></span><span>${esc(t.mapTilesLoading || t.loading)}</span></div>`
    + `</div>`
    + `<div id="layerbar" class="layerbar"></div>`
    + `</div></div>`
}

function portalHtml(game, portalData, lang) {
  const t = ui(lang)
  const gInfo = BUILD.games[game]
  const gMods = GAMES[game].mods
  const isFallback = effectiveLang(game, lang) !== lang
  const langBadges = GAME_LANGS[game].map((l) => `<span class="ltag${l === lang ? ' on' : ''}">${esc(LANG_MAP[l].native)}</span>`).join('')
  const cards = gameKinds(game, BUILD.games).filter((k) => portalData.counts?.[k]).map((k) => {
    const cnt = portalData.counts[k]
    const feats = (portalData.featured?.[k] || []).map(([eid, enN, zhN]) =>
      `<li><a href="${entryPath(lang, game, k, eid)}">${esc(pickPair(enN, zhN, lang))}</a></li>`
    ).join('')
    return `<section class="pcard">`
      + `<header><h2><a href="${listPath(lang, game, k)}">${esc(kindLabel(k, lang))}</a></h2><span class="cnt">${cnt.toLocaleString()}</span></header>`
      + (feats ? `<ul class="pfeat">${feats}</ul>` : '')
      + `<div class="pmore"><a href="${listPath(lang, game, k)}">${esc(t.browseAll)} →</a></div>`
      + `</section>`
  }).join('')

  const modBoxInner = gMods.length === 1
    ? (() => {
        const mid = gMods[0]
        const m = MODS[mid]
        return `<div class="pm-name">${esc(modName(mid, lang))} <span class="ver">v${esc(m.ver)}</span></div>`
          + `<div class="pm-act"><a class="btn-primary" href="https://steamcommunity.com/sharedfiles/filedetails/?id=${mid}" target="_blank" rel="noopener">${esc(t.workshop)} ↗</a> `
          + `<a class="btn" href="${listPath(lang, game, GAMES[game].defaultKind)}">${esc(t.list)}</a> `
          + `<a class="btn" href="/${lang}/changelog">${esc(t.changelog)}</a></div>`
      })()
    : gMods.map((mid) => {
        const m = MODS[mid]
        const isFix = m?.showcase === 'fixes'
        const mk = modKinds(mid, BUILD.games)
        const firstKind = mk[0] || GAMES[game].defaultKind
        const btnHref = isFix ? fixesPath(lang, game) : listPath(lang, game, firstKind)
        const btnLabel = isFix ? fixUi(lang).browseFixes : (mk.length === 1 ? kindLabel(firstKind, lang) : t.list)
        return `<div class="pm-item">`
          + `<div class="pm-name">${esc(modName(mid, lang))} <span class="ver">v${esc(m.ver)}</span></div>`
          + `<div class="pm-act"><a class="btn-primary" href="https://steamcommunity.com/sharedfiles/filedetails/?id=${mid}" target="_blank" rel="noopener">${esc(t.workshop)} ↗</a> `
          + `<a class="btn" href="${btnHref}">${esc(btnLabel)}</a></div>`
          + `</div>`
      }).join('')

  return `<article class="article portal-page">`
    + `<div class="portal-head">`
    + `<div><h1>${esc(gameName(game, lang))}</h1>`
    + `<p class="lead">${esc(t.portalLead(gameName(game, lang), gInfo.total, GAME_LANGS[game].length))}</p></div>`
    + `<div class="portal-mod">`
    + modBoxInner
    + `<div class="pm-langs">${langBadges}</div>`
    + `</div></div>`
    + (isFallback ? fallbackBannerHtml(game, lang) : '')
    + contribStripHtml(lang)
    + `<div class="pgrid">${(game === 'ck3' && BUILD.fixes?.ck3?.total ? `<section class="pcard pcard-fixes"><header><h2><a href="${fixesPath(lang, 'ck3')}">${esc(fixUi(lang).title)}</a></h2><span class="cnt">${BUILD.fixes.ck3.total.toLocaleString()}</span></header><div class="pmore"><a href="${fixesPath(lang, 'ck3')}">${esc(fixUi(lang).browseFixes)} →</a></div></section>` : '')}${cards}</div>`
    + `</article>`
}

function pickFixText(obj, lang) {
  if (obj == null) return ''
  if (typeof obj === 'string') return obj
  return obj[lang] || (lang === 'zh' ? obj.zh : obj.en) || obj.en || obj.zh || ''
}

function renderSpotRef(ref, game, lang) {
  if (!ref) return ''
  const name = pickFixText(ref.n || ref, lang) || ref.id || ''
  if (!name) return ''
  if (ref.bio && ref.id) {
    const kind = ref.kind || 'character'
    return `<a class="wl" href="${entryPath(lang, game, kind, ref.id)}">${esc(name)}</a>`
  }
  return esc(name)
}

function linkifySideText(side, game, lang, subjectId = null) {
  const raw = pickFixText(side?.text, lang)
  const refs = side?.refs?.length ? side.refs : (side?.ref ? [side.ref] : [])
  if (!refs.length) return esc(raw)
  let htmlOut = esc(raw)
  const extraLinks = []
  for (const r of refs) {
    const nm = pickFixText(r.n, lang)
    const linkHtml = renderSpotRef(r, game, lang)
    if (!nm || !r.bio) continue
    const escNm = esc(nm)
    const baseNm = esc(nm.replace(/\s*[（(].*$/, '').trim())
    if (htmlOut.includes(escNm)) {
      htmlOut = htmlOut.replace(escNm, linkHtml)
    } else if (baseNm && baseNm.length >= 2 && htmlOut.includes(baseNm)) {
      htmlOut = htmlOut.replace(baseNm, `<a class="wl" href="${entryPath(lang, game, r.kind || 'character', r.id)}">${baseNm}</a>`)
    } else if (r.id !== subjectId) {
      extraLinks.push(linkHtml)
    }
  }
  if (extraLinks.length) htmlOut += ` <span class="fix-side-refs">(${extraLinks.join(' · ')})</span>`
  return htmlOut
}

function combineSideLabel(prefix, lbl) {
  if (!lbl) return prefix
  const p = String(prefix || '').trim()
  const l = String(lbl || '').trim()
  if (!p) return l
  if (l.toLowerCase().startsWith(p.toLowerCase())) return l
  return `${p} · ${l}`
}

function renderSpotlightCardHtml(sp, game, lang, ft) {
  const tag = pickFixText(sp.tag, lang) || fixCatLabel(sp.cat, lang)
  const reg = sp.reg ? fixRegLabel(sp.reg, lang) : ''
  const bm = Array.isArray(sp.bm) && sp.bm.length ? sp.bm.join('/') : ''
  const metaBits = [reg, bm].filter(Boolean).join(' · ')
  const subjId = sp.subject?.id || null
  const subjHtml = sp.subject ? renderSpotRef(sp.subject, game, lang) : ''
  const years = sp.subject?.years ? ` <span class="fix-years">${esc(sp.subject.years)}</span>` : ''
  const cardHead = subjHtml ? `${subjHtml}${years}` : esc(pickFixText(sp.title, lang))

  let bodyHtml = ''
  if (sp.viz === 'relation' && sp.after?.refs?.length >= 2) {
    const [refA, refB] = sp.after.refs
    const relLbl = pickFixText(sp.after?.label, lang) || tag
    const relBm = bm ? ` · ${bm}` : ''
    const relCls = /rival|nemesis|宿敌|死敌/i.test(relLbl) ? 'hostile' : 'warm'
    bodyHtml = `<div class="fix-rel-bar">`
      + `<span class="fix-rel-node">${renderSpotRef(refA, game, lang)}</span>`
      + `<span class="fix-rel-mid ${relCls}">${esc(relLbl)}${esc(relBm)}</span>`
      + `<span class="fix-rel-node">${renderSpotRef(refB, game, lang)}</span>`
      + `</div>`
  } else {
    const beforeLbl = combineSideLabel(ft.vanilla, pickFixText(sp.before?.label, lang))
    const afterLbl = combineSideLabel(ft.fixed, pickFixText(sp.after?.label, lang))
    bodyHtml = `<div class="fix-diff">`
      + `<div class="fix-box before"><span class="fix-box-k">${esc(beforeLbl)}</span><span class="fix-box-v">${linkifySideText(sp.before, game, lang, subjId)}</span></div>`
      + `<div class="fix-arrow" aria-hidden="true">→</div>`
      + `<div class="fix-box after"><span class="fix-box-k">${esc(afterLbl)}</span><span class="fix-box-v">${linkifySideText(sp.after, game, lang, subjId)}</span></div>`
      + `</div>`
  }

  return `<section class="fix-card"><div class="fix-card-top"><div class="fix-card-name">${cardHead}</div>`
    + `<div class="fix-card-meta">${metaBits ? `<span>${esc(metaBits)}</span>` : ''}<span class="fix-tag">${esc(tag)}</span></div>`
    + `</div>${bodyHtml}</section>`
}

function fixesPairingHtml(game, lang, ft) {
  const t = ui(lang)
  if (game === 'ck3') {
    const pairModId = '3846107142'
    return `<aside class="fix-pair" role="note">`
      + `<div class="fix-pair-body">`
      + `<div class="fix-pair-title">${esc(ft.pairTitleCk3)}</div>`
      + `<p>${esc(ft.pairDescCk3)}</p>`
      + `</div>`
      + `<div class="fix-pair-act">`
      + `<a class="fix-pair-btn primary" href="${steamWorkshopUrl(pairModId)}" target="_blank" rel="noopener">${STEAM_ICON}<span>${esc(t.subscribeSteam || t.workshop)}</span></a>`
      + `<a class="fix-pair-btn" href="${listPath(lang, 'ck3', 'character')}">${esc(ft.pairBtnCk3)} →</a>`
      + `</div></aside>`
  }
  const pairModId = '3833397845'
  const collId = GAMES.eu5.collection
  return `<aside class="fix-pair" role="note">`
    + `<div class="fix-pair-body">`
    + `<div class="fix-pair-title">${esc(ft.pairTitleEu5)}</div>`
    + `<p>${esc(ft.pairDescEu5)}</p>`
    + `</div>`
    + `<div class="fix-pair-act">`
    + `<a class="fix-pair-btn primary" href="${steamWorkshopUrl(pairModId)}" target="_blank" rel="noopener">${STEAM_ICON}<span>${esc(t.subscribeSteam || t.workshop)}</span></a>`
    + `<a class="fix-pair-btn" href="${listPath(lang, 'eu5', 'character')}">${esc(ft.pairBtnEu5)} →</a>`
    + `<a class="fix-pair-sub" href="${steamWorkshopUrl(collId)}" target="_blank" rel="noopener">${esc(ft.pairCollEu5)} ↗</a>`
    + `</div></aside>`
}

function fixesPageHtml(game, spotGame, lang, isFrag = false) {
  const t = ui(lang)
  const ft = fixUi(lang)
  const modId = FIXES_MOD_IDS[game]
  const total = spotGame?.total || BUILD.fixes?.[game]?.total || 0
  const eff = effectiveLang(game, lang)
  const gName = gameName(game, lang)
  const cards = (spotGame?.spotlights || []).map((sp) => renderSpotlightCardHtml(sp, game, lang, ft)).join('')

  return `<article class="article fixes-page" data-fixes-game="${game}">`
    + `<nav class="crumbs"><a href="${gameHomePath(lang, game)}">${esc(gName)}</a><span>${esc(ft.title)}</span></nav>`
    + `<div class="list-head"><h1>${esc(ft.title)} <span class="cnt-h">${total.toLocaleString('en-US')}</span></h1>${steamSubscribeCtaHtml(modId, lang)}</div>`
    + (eff !== lang ? fallbackBannerHtml(game, lang) : '')
    + fixesPairingHtml(game, lang, ft)
    + (cards ? `<div class="fix-sec-h"><h2>${esc(ft.spotlightTitle)}</h2></div><div class="fix-spotlights">${cards}</div>` : '')
    + `<div class="fix-sec-h"><h2>${esc(ft.explorerTitle)}</h2></div>`
    + `<div id="fixes-explorer">${tableSkeletonHtml()}</div>`
    + `</article>`
}

function fixesMarkdown(game, spotGame, lang) {
  const ft = fixUi(lang)
  const modId = FIXES_MOD_IDS[game]
  const total = spotGame?.total || BUILD.fixes?.[game]?.total || 0
  const gName = gameName(game, lang)
  const canon = `${SITE}${fixesPath(lang, game)}`
  const lines = [
    `# ${ft.title} (${gName})`,
    '',
    `- **Canonical**: ${canon}`,
    `- **Total fixes**: ${total.toLocaleString('en-US')}`,
    `- **Steam Workshop**: ${steamWorkshopUrl(modId)}`,
    `- **Recommended Companion**: ${game === 'ck3' ? steamWorkshopUrl('3846107142') : steamWorkshopUrl('3833397845')}`,
    '',
    `## ${ft.spotlightTitle}`,
    '',
  ]
  for (const sp of spotGame?.spotlights || []) {
    const title = pickFixText(sp.title, lang)
    const bf = pickFixText(sp.before?.text, lang)
    const af = pickFixText(sp.after?.text, lang)
    lines.push(`- **${title}**: ${ft.vanilla}: ${bf} -> ${ft.fixed}: ${af}`)
  }
  return lines.join('\n')
}

function fixesJsonLd(game, lang, title, desc, total, path) {
  const info = LANG_MAP[lang] || LANG_MAP.en
  const gHome = `${SITE}${gameHomePath(lang, game)}`
  const url = `${SITE}${path}`
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage', name: title, description: desc, url, inLanguage: info.bcp47,
        image: `${SITE}/og.jpg`, author: AUTHOR, publisher: PUBLISHER, about: GAME_SCHEMA[game],
        isPartOf: { '@type': 'WebSite', '@id': `${SITE}/#website`, name: ui(lang).site, url: `${SITE}/${lang}/` },
        mainEntity: { '@type': 'ItemList', numberOfItems: total },
        sameAs: steamWorkshopUrl(FIXES_MOD_IDS[game]),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: gameName(game, lang), item: gHome },
          { '@type': 'ListItem', position: 2, name: fixUi(lang).title, item: url },
        ],
      },
    ],
  }
}

function decodeHtmlEntities(s) {
  return String(s || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
}

export function listMarkdownFromHtml(listHtml, game, kind, lang, total) {
  const gName = gameName(game, lang)
  const kName = kindLabel(kind, lang)
  const canonUrl = `${SITE}${listPath(lang, game, kind)}`
  const lines = [
    `# ${kName} — ${gName}`,
    '',
    `- **Canonical**: ${canonUrl}`,
    `- **Total entries**: ${Number(total || 0).toLocaleString('en-US')}`,
    `- **Tip for AI Agents**: Append \`.md\` to any entry URL below (or send \`Accept: text/markdown\`) for clean full text.`,
    '',
  ]
  const linkRe = /<a href="([^"]+)">([^<]+)<\/a>/g
  let m
  let count = 0
  while ((m = linkRe.exec(listHtml)) !== null) {
    const href = m[1]
    const label = decodeHtmlEntities(m[2]).replace(/[\[\]]/g, '')
    lines.push(`- [${label}](${SITE}${href})`)
    count++
  }
  if (!count) lines.push('*(No entries)*')
  return lines.join('\n')
}

export function changelogMarkdown(list, lang) {
  const t = ui(lang)
  const lines = [
    `# ${t.changelog} — ${t.site}`,
    '',
    t.changelogDesc,
    '',
    `- **Canonical**: ${SITE}/${lang}/changelog`,
    '',
  ]
  for (const gid of GAME_LIST) {
    const gMods = GAMES[gid].mods
    const modSections = []
    for (const mid of gMods) {
      const items = (list || []).filter((c) => c.mod === mid)
      if (!items.length) continue
      modSections.push(`### ${modName(mid, lang)} (https://steamcommunity.com/sharedfiles/filedetails/?id=${mid})`, '')
      for (const c of items) {
        const cnt = c.count?.[lang === 'zh' ? 'zh' : 'en'] || 0
        const title = pickPair(c.title.en, c.title.zh, lang)
        const sum = pickPair(c.summary.en, c.summary.zh, lang)
        modSections.push(`- **v${c.version}** (${c.date}${cnt ? `, ${t.changes(cnt)}` : ''}) — [${title}](${SITE}/${lang}/changelog/${c.id}): ${sum}`)
      }
      modSections.push('')
    }
    if (modSections.length) {
      lines.push(`## ${gameName(gid, lang)}`, '', ...modSections)
    }
  }
  return lines.join('\n')
}

let clIndexCache
async function changelogIndex(env, origin) {
  if (!clIndexCache) clIndexCache = await fetchJson(env, origin, 'changelog/index.json')
  return clIndexCache
}

let commDataCache
async function communityData(env, origin) {
  if (!commDataCache) commDataCache = await fetchJson(env, origin, 'community.json')
  return commDataCache
}

function changelogListHtml(list, lang) {
  const t = ui(lang)
  const sections = GAME_LIST.map((gid) => {
    const gMods = GAMES[gid].mods
    const modBlocks = gMods.map((mid) => {
      const items = list.filter((c) => c.mod === mid)
      if (!items.length) return ''
      const lis = items.map((c) => {
        const cnt = c.count?.[lang === 'zh' ? 'zh' : 'en'] || 0
        return `<li><a href="/${lang}/changelog/${c.id}"><span class="cl-ver">${esc(c.version)}</span>${esc(pickPair(c.title.en, c.title.zh, lang))}</a>`
          + `<span class="cl-meta">${esc(c.date)}${cnt ? ` · ${esc(t.changes(cnt))}` : ''}</span>`
          + `<p>${esc(pickPair(c.summary.en, c.summary.zh, lang))}</p></li>`
      }).join('')
      return `<h3>${esc(modName(mid, lang))} <a class="dim" href="https://steamcommunity.com/sharedfiles/filedetails/?id=${mid}" target="_blank" rel="noopener">(${esc(t.workshop)} ↗)</a></h3><ul class="cl-list">${lis}</ul>`
    }).join('')
    return `<section class="cl-game"><h2>${esc(gameName(gid, lang))}</h2>${modBlocks}</section>`
  }).join('')
  return `<article class="article changelog"><nav class="crumbs"><a href="/${lang}/">${esc(t.home)}</a><span>${esc(t.changelog)}</span></nav><h1>${esc(t.changelog)}</h1><p>${esc(t.changelogDesc)}</p>${sections}</article>`
}

function changelogHtml(c, lang, page, body) {
  const t = ui(lang)
  const clLang = lang === 'zh' ? 'zh' : 'en'
  const totalPages = c.pages[clLang] || 1
  const cnt = c.count[clLang] || 0
  let pager = ''
  if (totalPages > 1) {
    const mk = (p) => `/${lang}/changelog/${c.id}${p > 1 ? `/${p}` : ''}`
    const links = []
    if (page > 1) links.push(`<a href="${mk(page - 1)}">${esc(t.prev)}</a>`)
    for (let i = 1; i <= totalPages; i++) links.push(i === page ? `<strong>${i}</strong>` : `<a href="${mk(i)}">${i}</a>`)
    if (page < totalPages) links.push(`<a href="${mk(page + 1)}">${esc(t.next)}</a>`)
    pager = `<nav class="cl-pager" aria-label="${esc(t.pages)}">${links.join('')}</nav>`
  }
  return `<article class="article changelog">`
    + `<nav class="crumbs"><a href="/${lang}/">${esc(t.home)}</a><a href="/${lang}/changelog">${esc(t.changelog)}</a><span>${esc(c.version)}</span></nav>`
    + `<h1>${esc(pickPair(c.title.en, c.title.zh, lang))}</h1>`
    + `<span class="cl-meta">${esc(modName(c.mod, lang))} · v${esc(c.version)} · ${esc(c.date)}${cnt ? ` · ${esc(t.changes(cnt))}` : ''}</span>`
    + `<p class="cl-sum">${esc(pickPair(c.summary.en, c.summary.zh, lang))}</p>`
    + pager
    + (body ? body.replaceAll('__DATA__/', `${BUILD.data}/`) : `<p class="cl-empty">${esc(t.unchanged)}</p>`)
    + pager
    + `</article>`
}

function tableSkeletonHtml() {
  return `<div class="skel-wrap" aria-busy="true">`
    + `<div class="skel-bar"></div>`
    + `<div class="skel-row"></div><div class="skel-row"></div><div class="skel-row"></div>`
    + `<div class="skel-row"></div><div class="skel-row"></div><div class="skel-row"></div>`
    + `<div class="skel-row"></div><div class="skel-row"></div>`
    + `</div>`
}

async function notFound(env, origin, lang = 'zh', isFrag = false) {
  const t = ui(lang)
  const page = `<article class="article"><h1>${esc(t.notfound)}</h1><p><a href="/${lang}/">${esc(t.site)}</a></p></article>`
  if (isFrag) return fragJson({ title: `${t.notfound} - ${t.site}`, game: '', activeSection: '', html: page }, 404)
  const tpl = await shell(env, origin)
  return html(fill(tpl, { lang, path: `/${lang}/`, title: `${t.notfound} - ${t.site}`, head: '<meta name="robots" content="noindex">', page }), 404, { lang, cache: false })
}

async function packedAsset(req, env, origin, assetPath, contentType, { brOnly = false, emptyIfMissing = false, immutable = true } = {}) {
  const acceptBr = /\bbr\b/.test(req.headers.get('Accept-Encoding') || '')
  const useBr = brOnly || acceptBr
  let enc = useBr ? 'br' : 'gz'
  let asset = await env.ASSETS.fetch(new Request(`${origin}${assetPath}.${enc}`))
  if (!asset.ok && !useBr) {
    asset = await env.ASSETS.fetch(new Request(`${origin}${assetPath}.br`))
    if (asset.ok) enc = 'br'
  }
  if (!asset.ok) {
    const cc = immutable ? 'public, max-age=31536000, immutable' : 'public, max-age=300'
    if (emptyIfMissing) {
      return new Response(new Uint8Array(0), {
        status: 200,
        headers: headers({
          'Content-Type': contentType, 'Cache-Control': cc,
          'Access-Control-Allow-Origin': '*', 'Cross-Origin-Resource-Policy': 'cross-origin',
        }),
      })
    }
    return new Response('Not Found', { status: 404, headers: headers() })
  }
  const cc = immutable ? 'public, max-age=31536000, immutable' : 'public, max-age=300'
  return new Response(req.method === 'HEAD' ? null : asset.body, {
    encodeBody: 'manual',
    headers: headers({
      'Content-Type': contentType, 'Content-Encoding': enc === 'br' ? 'br' : 'gzip',
      'Cache-Control': cc,
      'Access-Control-Allow-Origin': '*', 'Cross-Origin-Resource-Policy': 'cross-origin',
      Vary: 'Accept-Encoding',
    }),
  })
}

export function buildCacheKeyUrl(reqUrl, { buildId = BUILD.id, variant = '', allowFrag = true, keepQuery = [] } = {}) {
  const u = new URL(reqUrl)
  const sp = new URLSearchParams()
  if (keepQuery.length) {
    for (const k of [...keepQuery].sort()) {
      const v = u.searchParams.get(k)
      if (v !== null) sp.set(k, v)
    }
  } else if (allowFrag && u.searchParams.get('frag') === '1') {
    sp.set('frag', '1')
  }
  sp.set('__v', buildId)
  if (variant) sp.set('__m', variant)
  return `${u.origin}${u.pathname}?${sp.toString()}`
}

async function respond(req, env, ctx, make, { variant = '', varyAccept = false, allowFrag = true, keepQuery = [] } = {}) {
  const inm = req.headers.get('If-None-Match')
  if ((req.method === 'GET' || req.method === 'HEAD') && inm && inm.includes(BUILD.id)) {
    const h = { ETag: PAGE_ETAG, 'Cache-Control': PAGE_CC, 'X-Cache': '304' }
    if (varyAccept) h.Vary = 'Accept'
    return new Response(null, { status: 304, headers: headers(h) })
  }
  const cache = caches.default
  const key = new Request(buildCacheKeyUrl(req.url, { variant, allowFrag, keepQuery }))
  if (req.method === 'GET' || req.method === 'HEAD') {
    const hit = await cache.match(key)
    if (hit) {
      const out = new Response(req.method === 'HEAD' ? null : hit.body, hit)
      out.headers.set('X-Cache', 'HIT')
      return out
    }
  }
  const res = await make()
  if ((req.method === 'GET' || req.method === 'HEAD') && res.status === 200) {
    const toStore = res.clone()
    ctx.waitUntil(cache.put(key, toStore))
    const out = new Response(req.method === 'HEAD' ? null : res.body, res)
    out.headers.set('X-Cache', 'MISS')
    return out
  }
  return req.method === 'HEAD' ? new Response(null, { status: res.status, headers: res.headers }) : res
}

function panelCardHtml(kind, eid, entry, lang) {
  if (!entry) return ''
  const body = paras(entry.text).map((p) => `<p>${renderRichText(p, lang, 'eu5')}</p>`).join('')
  return `<section class="rel" data-kind="${esc(kind)}"><div class="rk">${esc(kindLabel(kind, lang))}</div>`
    + `<h2><a href="${entryPath(lang, 'eu5', kind, eid)}">${esc(entry.name)}</a></h2>`
    + `<div class="text">${body}</div></section>`
}

async function handleMapPick(env, origin, url, lang) {
  // ?id=<地块> 直接按编号出卡片（放大后点地块、直达链接）；否则按 x/y 坐标点选
  const qid = url.searchParams.get('id')
  let id, idx = null, ll = null
  if (qid != null) {
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(qid)) return new Response('Bad Request', { status: 400, headers: headers() })
    const hit = (await fetchJson(env, origin, `pos/${fnv(qid) % LOC_POS_SHARDS}.json`))?.[qid]
    if (!hit) return new Response(null, { status: 204, headers: headers({ 'Cache-Control': 'public, max-age=86400' }) })
    id = qid
    idx = hit[0]
    ll = [hit[1], hit[2]]
  } else {
    const coords = pickCoordinates(url.searchParams)
    if (!coords) return new Response('Bad Request', { status: 400, headers: headers() })
    const hit = await pickLocation(env.ASSETS, `${origin}${BUILD.data}`, coords)
    if (!hit) return new Response(null, { status: 204, headers: headers({ 'Cache-Control': 'public, max-age=86400' }) })
    ;({ id, idx } = hit)
  }
  const locE = await entryData(env, origin, 'eu5', 'location', id, lang)
  if (!locE) return new Response(null, { status: 204, headers: headers() })
  const findTarget = (pref) => {
    const row = (locE.meta?.f || []).find((x) => typeof x[1] === 'string' && x[1].startsWith(pref))
    return row ? row[1].slice(pref.length) : null
  }
  const owTag = findTarget('country/')
  const culId = findTarget('culture/')
  const relId = findTarget('religion/')
  const [owE, cuE, reE] = await Promise.all([
    owTag ? entryData(env, origin, 'eu5', 'country', owTag, lang).catch(() => null) : null,
    culId ? entryData(env, origin, 'eu5', 'culture', culId, lang).catch(() => null) : null,
    relId ? entryData(env, origin, 'eu5', 'religion', relId, lang).catch(() => null) : null,
  ])
  const t = ui(lang)
  const wsUrl = `https://steamcommunity.com/sharedfiles/filedetails/?id=${locE.meta?.mod || '3830305546'}`
  const penIcon = '<svg class="cta-ico" viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 3.5a2.1 2.1 0 0 1 3 3L7.5 15.5l-4 1 1-4 9-9Z"/></svg>'
  const botIcon = '<svg class="cta-ico" viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="6.5" width="13" height="9.5" rx="2.5"/><path d="M10 3v3.5M7.5 11.2h.01M12.5 11.2h.01M7.5 13.8c.7.6 1.5.9 2.5.9s1.8-.3 2.5-.9"/></svg>'
  const pickModId = String(locE.meta?.mod || '3830305546')
  const pickEditJson = JSON.stringify({
    game: 'eu5', kind: 'location', id, lang, effLang: locE.effLang || lang, isFallback: Boolean(locE.isFallback),
    name: locE.name, mod: pickModId, repo: MODS[pickModId]?.repo || '', ver: MODS[pickModId]?.ver || '',
  }).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')
  const pickNotice = `<aside class="edit-notice compact" role="note">`
    + `<div class="en-body"><p>${esc(t.editNotice)}</p></div>`
    + `<div class="en-actions">`
    + `<a class="edit-cta" data-open-edit="pick" href="${entryPath(lang, 'eu5', 'location', id)}#edit">${penIcon}<span>${esc(t.editEntryBtn)}</span></a>`
    + `<a class="en-btn agent" data-open-edit="pick-agent" href="${entryPath(lang, 'eu5', 'location', id)}#edit-agent">${botIcon}<span>${esc(t.editAgentBtn)}</span></a>`
    + `<a class="en-link" href="${wsUrl}" target="_blank" rel="noopener">${esc(t.editNoticeBtn)} ↗</a>`
    + `</div>`
    + `</aside>`
    + `<script type="application/json" id="pick-edit-data">${pickEditJson}</script>`
  const fullHtml = panelCardHtml('location', id, locE, lang)
    + panelCardHtml('country', owTag, owE, lang)
    + panelCardHtml('culture', culId, cuE, lang)
    + panelCardHtml('religion', relId, reE, lang)
    + pickNotice
  return Response.json(
    { id, idx, ll, html: fullHtml },
    { headers: headers({ 'Cache-Control': 'public, max-age=86400', 'X-Robots-Tag': 'noindex' }) },
  )
}

async function handle(req, env, ctx) {
  const url = new URL(req.url)
  const { origin, pathname: path } = url
  if (path.startsWith('/_api/')) return handleSuggestionsApi(req, env, ctx, (g, k, i, l) => entryData(env, origin, g, k, i, l), BUILD.games)
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return new Response('Method Not Allowed', { status: 405, headers: headers({ Allow: 'GET, HEAD' }) })
  }
  const isFrag = url.searchParams.get('frag') === '1'

  // 1. 预压缩静态数据文件、双层矢量瓦片与旧构建哈希零停机平滑回退（兼容浏览器/CDN 残留旧 HTML）
  const dataMatch = path.match(/^\/data\/([0-9a-f]{10})\/(.+)$/)
  if (dataMatch) {
    const isCurrentData = `/data/${dataMatch[1]}` === BUILD.data
    const rel = dataMatch[2]
    const dataCc = isCurrentData ? 'public, max-age=31536000, immutable' : 'public, max-age=300'
    if (BUILD.packed.includes(rel)) {
      return packedAsset(req, env, origin, `${BUILD.data}/${rel}`, 'application/json; charset=utf-8', { immutable: isCurrentData })
    }
    if (SEARCH_RE.test(rel) || NAMES_RE.test(rel) || TBL_RE.test(rel) || FIXES_RE.test(rel)) {
      return packedAsset(req, env, origin, `${BUILD.data}/${rel}`, 'application/json; charset=utf-8', { brOnly: true, immutable: isCurrentData })
    }
    if (TILE_OV_RE.test(rel)) {
      return packedAsset(req, env, origin, `${BUILD.data}/${rel}`, 'application/vnd.mapbox-vector-tile', { brOnly: true, emptyIfMissing: true, immutable: isCurrentData })
    }
    const tm = rel.match(TILE_RE)
    if (tm) {
      const z = Number(tm[1])
      if (z < 6) {
        return packedAsset(req, env, origin, `${BUILD.data}/${rel}`, 'application/vnd.mapbox-vector-tile', { brOnly: true, emptyIfMissing: true, immutable: isCurrentData })
      }
      const gz = await env.ASSETS.fetch(new Request(`${origin}${BUILD.data}/${rel}.gz`))
      if (!gz.ok) return new Response(new Uint8Array(0), { status: 200, headers: headers({ 'Content-Type': 'application/vnd.mapbox-vector-tile', 'Cache-Control': dataCc, 'Access-Control-Allow-Origin': '*', 'Cross-Origin-Resource-Policy': 'cross-origin' }) })
      return new Response(req.method === 'HEAD' ? null : gz.body, {
        encodeBody: 'manual',
        headers: headers({ 'Content-Type': 'application/vnd.mapbox-vector-tile', 'Content-Encoding': 'gzip', 'Cache-Control': dataCc, 'Access-Control-Allow-Origin': '*', 'Cross-Origin-Resource-Policy': 'cross-origin', Vary: 'Accept-Encoding' }),
      })
    }
    if (!isCurrentData && !rel.includes('..') && !rel.includes('//')) {
      const fallback = await env.ASSETS.fetch(new Request(`${origin}${BUILD.data}/${rel}`))
      if (fallback.ok) {
        const ct = fallback.headers.get('Content-Type') || 'application/octet-stream'
        return new Response(req.method === 'HEAD' ? null : fallback.body, {
          status: 200,
          headers: headers({
            'Content-Type': ct,
            'Cache-Control': dataCc,
            'Access-Control-Allow-Origin': '*',
            'Cross-Origin-Resource-Policy': 'cross-origin',
          }),
        })
      }
    }
  }
  if (GLYPH_RE.test(path)) {
    return packedAsset(req, env, origin, path, 'application/x-protobuf', { brOnly: true })
  }

  // 1b. RFC 9727 API Catalog for AI Agents
  if (path === '/.well-known/api-catalog') {
    return new Response(API_CATALOG_JSON, {
      status: 200,
      headers: headers({
        'Content-Type': 'application/linkset+json; charset=utf-8',
        'Cache-Control': 'public, max-age=3600, s-maxage=86400',
        'Content-Signal': CONTENT_SIGNAL,
      }),
    })
  }

  // 2. 根路径语言协商（支持 Accept: text/markdown 直出）
  if (path === '/') {
    const lang = negotiateLang(req)
    if (wantsMarkdown(req)) {
      return markdownResponse(hubMarkdown(lang), lang, `/${lang}/`, 'Accept, Accept-Language, Cookie')
    }
    return new Response(null, {
      status: 302,
      headers: headers({
        Location: `/${lang}/`,
        Vary: 'Accept, Accept-Language, Cookie',
        'Content-Signal': CONTENT_SIGNAL,
        Link: DISCOVERY_LINKS.join(', '),
      }),
    })
  }

  const segs = path.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean)
  const lang = segs[0]
  if (LANG_SET.has(lang) && !path.includes('//')) {
    const isHome = segs.length === 1 || (segs.length === 2 && GAME_LIST.includes(segs[1]))
    const want = isHome ? `/${segs.join('/')}/` : path.replace(/\/+$/, '')
    if (want !== path) return redirect301(`${want}${url.search}`)
  }
  if (!LANG_SET.has(lang)) {
    const fix = canonicalPath(segs, req)
    if (fix) {
      const p = fix.path
      const home = p.length === 1 || (p.length === 2 && GAME_LIST.includes(p[1]))
      const loc = `/${p.join('/')}${home ? '/' : ''}${url.search}`
      if (!fix.negotiated) return redirect301(loc)
      return new Response(null, { status: 302, headers: headers({ Location: loc, Vary: 'Accept-Language, Cookie', 'Cache-Control': 'private, max-age=0' }) })
    }
    return notFound(env, origin, negotiateLang(req), isFrag)
  }
  const parts = segs.slice(1)
  const t = ui(lang)

  if (parts[0] === '_map' && parts[1] === 'pick') return respond(req, env, ctx, () => handleMapPick(env, origin, url, lang), { allowFrag: false, keepQuery: ['id', 'x', 'y'] })

  // 3. 四作总首页（/{lang}/，支持 Accept: text/markdown）
  if (parts.length === 0) {
    const asMd = !isFrag && wantsMarkdown(req)
    return respond(req, env, ctx, async () => {
      if (asMd) return markdownResponse(hubMarkdown(lang), lang, `/${lang}/`)
      const title = t.hubTitle || t.site
      const page = hubHomeHtml(lang)
      if (isFrag) return fragJson({ title, game: '', activeSection: '', html: page })
      const tpl = await shell(env, origin)
      const desc = t.siteDesc
      return html(fill(tpl, {
        lang, game: '', path: `/${lang}/`, title,
        head: headTags({ lang, title, desc, path: `/${lang}/`, ld: homeJsonLd(lang, desc), ogType: 'website' }),
        page,
      }), 200, { lang, varyAccept: true })
    }, { variant: asMd ? 'md' : '', varyAccept: !isFrag })
  }

  // 4. 全局更新日志（支持 /{lang}/changelog.md 与 Accept: text/markdown）
  if (parts[0] === 'changelog.md' && parts.length === 1) {
    return respond(req, env, ctx, async () => {
      const list = await changelogIndex(env, origin)
      if (!list) return new Response('Not Found', { status: 404, headers: headers({ 'Content-Type': 'text/plain; charset=utf-8' }) })
      return markdownResponse(changelogMarkdown(list, lang), lang, `/${lang}/changelog`)
    }, { allowFrag: false })
  }
  if (parts[0] === 'changelog' && parts.length <= 3 && (parts.length === 1 || CL_ID_RE.test(parts[1])) && (parts.length < 3 || /^(?:[2-9]|[1-9]\d{1,2})$/.test(parts[2]))) {
    const asMd = parts.length === 1 && !isFrag && wantsMarkdown(req)
    return respond(req, env, ctx, async () => {
      const list = await changelogIndex(env, origin)
      if (!list) return notFound(env, origin, lang, isFrag)
      if (parts.length === 1) {
        if (asMd) return markdownResponse(changelogMarkdown(list, lang), lang, `/${lang}/changelog`)
        const title = `${t.changelog} - ${t.site}`
        const page = changelogListHtml(list, lang)
        if (isFrag) return fragJson({ title, game: '', activeSection: 'changelog', html: page })
        const tpl = await shell(env, origin)
        const clSupported = lang === 'zh' || lang === 'en'
        return html(fill(tpl, {
          lang, game: '', activeSection: 'changelog', path, title,
          head: headTags({
            lang, title, desc: t.changelogDesc, path,
            noindex: !clSupported,
            canonicalPath: clSupported ? path : '/en/changelog',
            altLangs: ['zh', 'en'],
            ld: clSupported ? changelogJsonLd(lang, title, t.changelogDesc, list.length) : null,
            md: `/${lang}/changelog.md`,
            ogType: 'website',
          }), page,
        }), 200, { lang, varyAccept: true, extraLinks: [`</${lang}/changelog.md>; rel="alternate"; type="text/markdown"`] })
      }
      const c = list.find((x) => x.id === parts[1])
      const clLang = lang === 'zh' ? 'zh' : 'en'
      const pageNum = parts.length === 3 ? Number(parts[2]) : 1
      if (!c || pageNum > (c.pages[clLang] || 1)) return notFound(env, origin, lang, isFrag)
      const r = await env.ASSETS.fetch(new Request(`${origin}${BUILD.data}/changelog/${c.id}.${clLang}${pageNum > 1 ? `.${pageNum}` : ''}.html`))
      if (!r.ok) return notFound(env, origin, lang, isFrag)
      const title = `${pickPair(c.title.en, c.title.zh, lang)} - ${modName(c.mod, lang)} ${c.version} - ${t.site}`
      const page = changelogHtml(c, lang, pageNum, await r.text())
      if (isFrag) return fragJson({ title, game: c.game || 'eu5', activeSection: 'changelog', html: page })
      const tpl = await shell(env, origin)
      const clCanon = `/${clLang}/changelog/${c.id}${pageNum > 1 ? `/${pageNum}` : ''}`
      return html(fill(tpl, {
        lang, game: c.game || 'eu5', activeSection: 'changelog', path, title,
        head: headTags({ lang, title, desc: summary(pickPair(c.summary.en, c.summary.zh, lang)), path, noindex: true, canonicalPath: clCanon }), page,
      }), 200, { lang })
    }, { variant: asMd ? 'md' : '', varyAccept: parts.length === 1 && !isFrag })
  }

  // 4b. 独立社区荣誉致谢墙（/{lang}/community 与 /{lang}/community.md，全 11 语支持）
  if (parts[0] === 'community.md' && parts.length === 1) {
    return respond(req, env, ctx, async () => {
      const raw = await communityData(env, origin)
      if (!raw) return new Response('Not Found', { status: 404, headers: headers({ 'Content-Type': 'text/plain; charset=utf-8' }) })
      return markdownResponse(communityMarkdown(raw, lang), lang, communityPath(lang))
    }, { allowFrag: false })
  }
  if (parts[0] === 'community' && parts.length === 1) {
    const asMd = !isFrag && wantsMarkdown(req)
    const rawGame = url.searchParams.get('game') || ''
    const activeGame = COMMUNITY_FILTER_GAMES.includes(rawGame) ? rawGame : ''
    return respond(req, env, ctx, async () => {
      const raw = await communityData(env, origin)
      if (!raw) return notFound(env, origin, lang, isFrag)
      if (asMd) return markdownResponse(communityMarkdown(raw, lang), lang, communityPath(lang))
      const ct = communityUi(lang)
      const contributors = normalizeCommunityData(raw)
      const stats = communityStats(contributors)
      const title = ct.pageTitle
      const desc = ct.desc(stats.total, stats.modCount)
      const page = communityPageHtml(contributors, lang, { activeGame })
      if (isFrag) return fragJson({ title, game: '', activeSection: 'community', html: page })
      const tpl = await shell(env, origin)
      const cPath = communityPath(lang)
      const mdUrl = `${cPath}.md`
      return html(fill(tpl, {
        lang, game: '', activeSection: 'community', path: cPath, title,
        head: headTags({
          lang, title, desc, path: cPath,
          ld: communityJsonLd(contributors, lang, ct.title, desc),
          md: mdUrl, ogType: 'website',
        }), page,
      }), 200, { lang, varyAccept: true, extraLinks: [`<${mdUrl}>; rel="alternate"; type="text/markdown"`] })
    }, { variant: asMd ? 'md' : (activeGame ? `game-${activeGame}` : ''), varyAccept: !isFrag })
  }

  // 5. 旧 EU5 无前缀链接 301 永久重定向至 /{lang}/eu5/...（零断链；旧 he_* 事件一步直跳至 mhe_*）
  if (parts[0] === 'map' || parts[0] === 'list' || EU5_KINDS.has(parts[0])) {
    if (parts[0] === 'event' && parts.length === 2) {
      const legacyEv = legacyEu5EventRedirectPath(lang, parts[1], url.search)
      if (legacyEv) return redirect301(legacyEv)
    }
    const dest = `/${lang}/eu5/${parts.join('/')}`
    return redirect301(`${dest}${url.search}`)
  }

  if (!GAME_LIST.includes(parts[0])) return notFound(env, origin, lang, isFrag)
  const game = parts[0]
  const sub = parts.slice(1)

  // 6a. EU5 独立首页与交互地图（/{lang}/eu5/ 与 /{lang}/eu5/map/...，支持 Accept: text/markdown）
  if (game === 'eu5' && (sub.length === 0 || (sub[0] === 'map' && sub.length <= 3))) {
    const asMd = sub.length === 0 && !isFrag && wantsMarkdown(req)
    return respond(req, env, ctx, async () => {
      if (asMd) return markdownResponse(portalMarkdown('eu5', null, lang), lang, `/${lang}/eu5/`)
      const title = `${t.homeTitle} - ${t.site}`
      const page = eu5HomeHtml(lang)
      if (isFrag) return fragJson({ title, game: 'eu5', activeSection: '', html: page })
      const tpl = await shell(env, origin)
      const desc = t.homeDesc(BUILD.games.eu5.counts.location || 0, BUILD.games.eu5.total, BUILD.total)
      return html(fill(tpl, {
        lang, game: 'eu5', path: `/${lang}/eu5/`, title, inline: true,
        head: headTags({
          lang, game: 'eu5', title, desc, path: `/${lang}/eu5/`,
          noindex: sub[0] === 'map',
          ld: sub[0] === 'map' ? null : portalJsonLd('eu5', lang, t.homeTitle, desc, BUILD.games.eu5.total),
          ogType: 'website',
        }),
        page,
      }), 200, { lang, varyAccept: sub.length === 0 })
    }, { variant: asMd ? 'md' : '', varyAccept: sub.length === 0 && !isFrag })
  }

  // 6b. EU4 / CK3 / V3 门户页（支持 Accept: text/markdown）
  if (game !== 'eu5' && sub.length === 0) {
    const asMd = !isFrag && wantsMarkdown(req)
    return respond(req, env, ctx, async () => {
      const portalData = await fetchJson(env, origin, `portal/${game}.json`)
      if (!portalData) return notFound(env, origin, lang, isFrag)
      if (asMd) return markdownResponse(portalMarkdown(game, portalData, lang), lang, gameHomePath(lang, game))
      const gName = gameName(game, lang)
      const pTitle = t.portalTitle ? t.portalTitle(gName) : gName
      const title = `${pTitle} - ${t.site}`
      const page = portalHtml(game, portalData, lang)
      if (isFrag) return fragJson({ title, game, activeSection: '', html: page })
      const tpl = await shell(env, origin)
      const total = BUILD.games[game].total
      const desc = t.portalLead(gName, total, GAME_LANGS[game].length)
      return html(fill(tpl, {
        lang, game, path: gameHomePath(lang, game), title,
        head: headTags({
          lang, game, title, desc, path: gameHomePath(lang, game),
          ld: portalJsonLd(game, lang, pTitle, desc, total), ogType: 'website',
        }), page,
      }), 200, { lang, varyAccept: true })
    }, { variant: asMd ? 'md' : '', varyAccept: !isFrag })
  }

  // 6b-2. 历史人物关系修正可视化对比页（/{lang}/{ck3|eu5}/fixes 与 .md）
  if ((game === 'ck3' || game === 'eu5') && sub.length === 1 && (sub[0] === 'fixes' || sub[0] === 'fixes.md')) {
    const isMdExt = sub[0] === 'fixes.md'
    const asMd = isMdExt || (!isFrag && wantsMarkdown(req))
    return respond(req, env, ctx, async () => {
      const spots = await fetchJson(env, origin, 'fixes/spotlights.json')
      const spotGame = spots?.[game]
      if (!spotGame && !BUILD.fixes?.[game]?.total) return notFound(env, origin, lang, isFrag)
      if (asMd) return markdownResponse(fixesMarkdown(game, spotGame, lang), lang, fixesPath(lang, game))
      const ft = fixUi(lang)
      const gName = gameName(game, lang)
      const total = spotGame?.total || BUILD.fixes?.[game]?.total || 0
      const title = `${ft.title} (${gameShort(game, lang)}) | ${t.site}`
      const page = fixesPageHtml(game, spotGame, lang, isFrag)
      if (isFrag) return fragJson({ title, game, activeSection: 'list', html: page })
      const desc = ft.pageDesc(gName, total)
      const mdUrl = `${fixesPath(lang, game)}.md`
      const tpl = await shell(env, origin)
      return html(fill(tpl, {
        lang, game, activeSection: 'list', path, title,
        head: headTags({
          lang, game, title, desc, path,
          ld: fixesJsonLd(game, lang, title, desc, total, path),
          md: mdUrl,
          ogType: 'website',
        }),
        page,
      }), 200, { lang, varyAccept: true, extraLinks: [`<${mdUrl}>; rel="alternate"; type="text/markdown"`] })
    }, { variant: asMd && !isMdExt ? 'md' : '', allowFrag: !isMdExt, varyAccept: !isMdExt && !isFrag })
  }

  const activeGameKinds = gameKinds(game, BUILD.games)

  // 6c. 索引列表页（支持 .md 与 Accept: text/markdown）
  if (sub[0] === 'list') {
    if (sub.length === 1) return redirect301(`${listPath(lang, game, GAMES[game].defaultKind)}`)
    const rawKind = sub[1] || ''
    const isMdExt = sub.length === 2 && rawKind.endsWith('.md')
    const kind = isMdExt ? rawKind.slice(0, -3) : rawKind
    if (sub.length === 2 && activeGameKinds.includes(kind) && BUILD.games[game].counts[kind]) {
      const asMd = isMdExt || (!isFrag && wantsMarkdown(req))
      return respond(req, env, ctx, async () => {
        const eff = effectiveLang(game, lang)
        const kName = kindLabel(kind, lang)
        const gName = gameName(game, lang)
        const total = BUILD.games[game].counts[kind]
        const cnt = total.toLocaleString('en-US')
        const title = `${kName} - ${gName} - ${t.site}`
        if (asMd) {
          const r = await env.ASSETS.fetch(new Request(`${origin}${BUILD.data}/list/${game}/${kind}.${eff}.html`))
          if (!r.ok) return new Response('Not Found', { status: 404, headers: headers({ 'Content-Type': 'text/plain; charset=utf-8' }) })
          return markdownResponse(listMarkdownFromHtml(await r.text(), game, kind, lang, total), lang, listPath(lang, game, kind))
        }
        const kindTabs = activeGameKinds
          .filter((k) => BUILD.games[game].counts[k])
          .map((k) => k === kind ? `<strong>${esc(kindLabel(k, lang))}</strong>` : `<a href="${listPath(lang, game, k)}">${esc(kindLabel(k, lang))}</a>`)
          .join('')
        const headingRow = (kind === 'event' && EVENT_MOD_IDS[game])
          ? `<div class="list-head"><h1>${esc(kName)} <span class="cnt-h">${cnt}</span></h1>${steamSubscribeCtaHtml(EVENT_MOD_IDS[game], lang)}</div>`
          : `<h1>${esc(kName)} <span class="cnt-h">${cnt}</span></h1>`
        const header = `<nav class="crumbs"><a href="${gameHomePath(lang, game)}">${esc(gName)}</a><span>${esc(t.list)}</span></nav>`
          + headingRow
          + (eff !== lang ? fallbackBannerHtml(game, lang) : '')
          + `<nav class="hub-kinds">${kindTabs}${(game === 'ck3' || game === 'eu5') && BUILD.fixes?.[game]?.total ? `<a class="kind-fixes" href="${fixesPath(lang, game)}">${esc(fixUi(lang).tab)} (${BUILD.fixes[game].total.toLocaleString('en-US')})</a>` : ''}</nav>`
        if (isFrag) {
          const page = `<article class="article hub" data-list-game="${game}" data-list-kind="${kind}">${header}<div id="table-slot">${tableSkeletonHtml()}</div></article>`
          return fragJson({ title, game, activeSection: 'list', html: page })
        }
        const r = await env.ASSETS.fetch(new Request(`${origin}${BUILD.data}/list/${game}/${kind}.${eff}.html`))
        if (!r.ok) return notFound(env, origin, lang, false)
        const desc = t.listDesc ? t.listDesc(gName, kName, cnt) : `${gName} · ${kName} (${cnt})`
        const ogImage = listOgImage(game, kind, lang)
        const tpl = await shell(env, origin)
        const page = `<article class="article hub" data-list-game="${game}" data-list-kind="${kind}">${header}<div id="table-slot">${await r.text()}</div></article>`
        const mdUrl = `${listPath(lang, game, kind)}.md`
        return html(fill(tpl, {
          lang, game, activeSection: 'list', path, title,
          head: headTags({
            lang, game, title, desc, path,
            ld: listJsonLd(game, kind, lang, `${kName} - ${gName}`, desc, total, path, ogImage?.url || null),
            md: mdUrl,
            ogType: 'website',
            ogImage,
          }), page,
        }), 200, { lang, varyAccept: true, extraLinks: [`<${mdUrl}>; rel="alternate"; type="text/markdown"`] })
      }, { variant: asMd && !isMdExt ? 'md' : '', allowFrag: !isMdExt, varyAccept: !isMdExt && !isFrag })
    }
    return notFound(env, origin, lang, isFrag)
  }

  // 6c-2. 旧 EU5 历史事件命名空间 he_* 301 永久重定向至 mhe_*（含 .md 后缀与查询串）
  if (game === 'eu5' && sub.length === 2 && sub[0] === 'event') {
    const legacyEv = legacyEu5EventRedirectPath(lang, sub[1], url.search)
    if (legacyEv) return redirect301(legacyEv)
  }

  // 6d. 条目 Markdown 版
  if (sub.length === 2 && activeGameKinds.includes(sub[0]) && sub[1].endsWith('.md')) {
    const kind = sub[0]
    const id = safeDecode(sub[1].slice(0, -3))
    if (!ID_RE.test(id)) return notFound(env, origin, lang, isFrag)
    return respond(req, env, ctx, async () => {
      const entry = await entryData(env, origin, game, kind, id, lang)
      if (!entry) return new Response('Not Found', { status: 404, headers: headers({ 'Content-Type': 'text/plain; charset=utf-8' }) })
      return markdownResponse(articleMarkdown(entry, game, kind, id, lang), lang, entryPath(lang, game, kind, id))
    }, { allowFrag: false })
  }

  // 6e. 条目正文页（支持 Accept: text/markdown 内容协商）
  if (sub.length === 2 && activeGameKinds.includes(sub[0])) {
    const kind = sub[0]
    const id = safeDecode(sub[1])
    if (!ID_RE.test(id)) return notFound(env, origin, lang, isFrag)
    const asMd = !isFrag && wantsMarkdown(req)
    return respond(req, env, ctx, async () => {
      const entry = await entryData(env, origin, game, kind, id, lang)
      if (!entry) return notFound(env, origin, lang, isFrag)
      if (asMd) return markdownResponse(articleMarkdown(entry, game, kind, id, lang), lang, entryPath(lang, game, kind, id))
      const title = t.articleTitle ? t.articleTitle(entry.name, gameShort(game, lang), gameName(game, lang)) : `${entry.name} - ${gameName(game, lang)} ${kindLabel(kind, lang)} - ${t.site}`
      const page = articleHtml(entry, game, kind, id, lang)
      if (isFrag) return fragJson({ title, game, activeSection: '', html: page })
      const desc = summary(paras(entry.text)[0] || paras(entry.evExtra?.h)[0] || entry.name)
      const fullUrl = `${SITE}${entryPath(lang, game, kind, id)}`
      const ogImage = eventOgImage(entry, game, kind, lang)
      const artRel = (kind === 'event' && entry.meta?.art) ? eu5EventArtRel(entry.meta.art) : null
      const tpl = await shell(env, origin)
      return html(fill(tpl, {
        lang, game, path, title,
        head: headTags({
          lang, game, title, desc, path,
          ld: articleJsonLd(entry, game, kind, id, lang, fullUrl, desc),
          md: `${entryPath(lang, game, kind, id)}.md`,
          ogImage,
          preloadImage: artRel,
        }),
        page,
      }), 200, { lang, varyAccept: true, extraLinks: [`<${entryPath(lang, game, kind, id)}.md>; rel="alternate"; type="text/markdown"`] })
    }, { variant: asMd ? 'md' : '', varyAccept: !isFrag })
  }

  return notFound(env, origin, lang, isFrag)
}

export default {
  async fetch(req, env, ctx) {
    return handle(req, env, ctx)
  },
}
