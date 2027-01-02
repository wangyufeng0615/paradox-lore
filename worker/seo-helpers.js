// SEO title-intent enrichment and structured data (JSON-LD) helpers for Worker SSR.
// Kept in a dedicated module so worker/index.js changes stay surgical and conflict-free.
import {
  SITE, LANGS, LANG_MAP, GAME_LANGS, GAME_LIST, GAMES, MODS,
  ui, kindLabel, gameName, gameShort, modName, gameHomePath, listPath,
} from '../web/src/shared.js'

const SPECIAL_FOLD_RE = /[łŁøØđĐðÐþÞßæÆœŒıİ‑–—−]/g
const SPECIAL_FOLD_MAP = {
  ł: 'l', Ł: 'l', ø: 'o', Ø: 'o', đ: 'd', Đ: 'd', ð: 'd', Ð: 'd',
  þ: 'th', Þ: 'th', ß: 'ss', æ: 'ae', Æ: 'ae', œ: 'oe', Œ: 'oe',
  ı: 'i', İ: 'i', '‑': '-', '–': '-', '—': '-', '−': '-',
}

function foldForMatch(s) {
  if (!s) return ''
  return String(s)
    .replace(SPECIAL_FOLD_RE, (ch) => SPECIAL_FOLD_MAP[ch] || ch)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/([\u3040-\u9fff])[·・](?=[\u3040-\u9fff])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

/**
 * Pick a prominent common historical alias for `<title>` when not already present in `name`.
 */
export function pickTitleAlias(meta, name, lang) {
  const ta = meta?.ta
  if (!ta || typeof ta !== 'object') return ''
  const raw = lang === 'zh' ? ta.zh : (lang === 'en' ? ta.en : (ta[lang] || ''))
  const alias = String(raw || '').trim()
  if (!alias) return ''
  const fn = foldForMatch(name)
  const fa = foldForMatch(alias)
  if (!fa || fn.includes(fa)) return ''
  return alias
}

/**
 * Enrich entry display name with its common historical alias for `<title>` search intent,
 * e.g. "Karl (Charlemagne)" or "卡尔·加洛林（查理曼）".
 */
export function formatEntryTitleName(name, meta, lang) {
  const alias = pickTitleAlias(meta, name, lang)
  if (!alias) return name
  return (lang === 'zh' || lang === 'ja') ? `${name}（${alias}）` : `${name} (${alias})`
}

/**
 * Build the full `<title>` for an encyclopedia entry page, including prominent historical
 * aliases when available and avoiding em-dashes.
 */
export function buildArticleTitle(entry, game, kind, lang) {
  const t = ui(lang)
  const displayName = formatEntryTitleName(entry.name, entry.meta, lang)
  const raw = t.articleTitle
    ? t.articleTitle(displayName, gameShort(game, lang), gameName(game, lang))
    : `${displayName} - ${gameName(game, lang)} ${kindLabel(kind, lang)} - ${t.site}`
  return raw.replace(/\s*[—–]\s*/g, ' - ')
}

/**
 * Build Schema.org SoftwareApplication nodes for free Steam Workshop mods.
 */
export function buildSoftwareApplicationNodes(modIds, lang, author) {
  const nodes = []
  for (const rawId of modIds || []) {
    const mid = String(rawId)
    const m = MODS[mid]
    if (!m) continue
    const langs = (GAME_LANGS[m.game] || ['en', 'zh']).map((c) => LANG_MAP[c]?.bcp47 || c)
    nodes.push({
      '@type': 'SoftwareApplication',
      '@id': `${SITE}/#mod-${mid}`,
      name: modName(mid, lang),
      applicationCategory: 'GameApplication',
      operatingSystem: 'Windows, macOS, Linux',
      softwareVersion: m.ver || '1.0.0',
      url: `https://steamcommunity.com/sharedfiles/filedetails/?id=${mid}`,
      isAccessibleForFree: true,
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
      },
      author,
      inLanguage: langs,
    })
  }
  return nodes
}

/**
 * Build WebSite JSON-LD with SearchAction + SoftwareApplication nodes for the site hub.
 */
export function buildHomeJsonLd({ lang, desc, author, publisher, gameSchema }) {
  const info = LANG_MAP[lang] || LANG_MAP.en
  const t = ui(lang)
  const names = [...new Set(LANGS.map((l) => ui(l.code).site))]
  const allModIds = GAME_LIST.flatMap((g) => GAMES[g].mods)
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${SITE}/#website`,
        url: `${SITE}/${lang}/`,
        name: t.site,
        alternateName: names.filter((n) => n !== t.site),
        description: desc,
        inLanguage: info.bcp47,
        author,
        publisher,
        about: GAME_LIST.map((g) => gameSchema[g]),
        potentialAction: {
          '@type': 'SearchAction',
          target: {
            '@type': 'EntryPoint',
            urlTemplate: `${SITE}/${lang}/?q={search_term_string}`,
          },
          'query-input': 'required name=search_term_string',
        },
      },
      ...buildSoftwareApplicationNodes(allModIds, lang, author),
    ],
  }
}

/**
 * Build CollectionPage + BreadcrumbList + SoftwareApplication JSON-LD for a game portal page.
 */
export function buildPortalJsonLd({ game, lang, title, desc, total, author, gameSchema, imageUrl = `${SITE}/og.jpg` }) {
  const info = LANG_MAP[lang] || LANG_MAP.en
  const gHome = `${SITE}${gameHomePath(lang, game)}`
  const modId = GAMES[game].collection || GAMES[game].mods[0]
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        name: title,
        description: desc,
        url: gHome,
        inLanguage: info.bcp47,
        image: imageUrl,
        author,
        about: gameSchema[game],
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
      ...buildSoftwareApplicationNodes(GAMES[game].mods, lang, author),
    ],
  }
}

/**
 * Resolve ISO-8601 dateModified for an entry from BUILD metadata.
 */
export function resolveEntryDateModified(meta, buildInfo) {
  const modId = meta?.mod ? String(meta.mod) : ''
  return (modId && buildInfo?.modDates?.[modId]) || buildInfo?.builtAt || ''
}

/**
 * Build Article + BreadcrumbList JSON-LD with dateModified and alternateName support.
 */
export function buildArticleJsonLd({
  entry, game, kind, lang, url, desc, imageUrl, author, publisher, gameSchema, citations = [], dateModified = '',
}) {
  const { meta, name } = entry
  const info = LANG_MAP[lang] || LANG_MAP.en
  const gHome = `${SITE}${gameHomePath(lang, game)}`
  const alias = pickTitleAlias(meta, name, lang)
  const crumbs = [
    { '@type': 'ListItem', position: 1, name: gameName(game, lang), item: gHome },
    { '@type': 'ListItem', position: 2, name: kindLabel(kind, lang), item: `${SITE}${listPath(lang, game, kind)}` },
    { '@type': 'ListItem', position: 3, name, item: url },
  ]
  const thingNode = meta.wd
    ? {
        '@type': 'Thing',
        name,
        ...(alias ? { alternateName: alias } : {}),
        sameAs: `https://www.wikidata.org/wiki/${meta.wd}`,
      }
    : null
  const articleNode = {
    '@type': 'Article',
    headline: alias ? formatEntryTitleName(name, meta, lang) : name,
    ...(alias ? { alternateName: alias } : {}),
    description: desc,
    url,
    inLanguage: info.bcp47,
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    image: imageUrl || `${SITE}/og.jpg`,
    ...(dateModified ? { dateModified } : {}),
    author,
    publisher,
    about: thingNode ? [gameSchema[game], thingNode] : gameSchema[game],
    isPartOf: { '@type': 'WebSite', '@id': `${SITE}/#website`, name: ui(lang).site, url: `${SITE}/${lang}/` },
    keywords: [gameName(game, lang), kindLabel(kind, lang), alias, ...((lang === 'zh' ? meta.c?.zh : meta.c?.en) || [])].filter(Boolean),
    ...(citations.length ? { citation: citations } : {}),
  }
  return {
    '@context': 'https://schema.org',
    '@graph': [
      articleNode,
      { '@type': 'BreadcrumbList', itemListElement: crumbs },
    ],
  }
}
