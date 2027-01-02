// 独立社区荣誉致谢墙页面（/{lang}/community 与 /{lang}/community.md）渲染模块
import {
  SITE, LANG_MAP, ui, communityUi, kindLabel, gameShort, modName,
  esc, entryPath, listPath, communityPath,
} from '../web/src/shared.js'

export const COMMUNITY_FILTER_GAMES = ['ck3', 'eu5', 'v3', 'eu4']

const SAFE_URL_RE = /^https?:\/\//i
const SAFE_AVATAR_RE = /^\/avatars\/community\/[a-z0-9_-]+\.(?:webp|png|jpe?g)$/i
const VALID_GAMES = new Set(COMMUNITY_FILTER_GAMES)

const pickPair = (en, zh, lang) => (lang === 'zh' ? (zh || en || '') : (en || zh || ''))

export function safeExternalUrl(raw) {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!SAFE_URL_RE.test(trimmed)) return null
  try {
    const u = new URL(trimmed)
    return (u.protocol === 'https:' || u.protocol === 'http:') ? u.href : null
  } catch {
    return null
  }
}

export function safeAvatarPath(raw) {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  return SAFE_AVATAR_RE.test(trimmed) ? trimmed : null
}

export function pickMonogram(name) {
  const clean = String(name || '').replace(/^@+/, '').trim()
  if (!clean) return '?'
  const first = clean[0]
  if (/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(first)) return first
  const tokens = clean.match(/[A-Za-z]+/g) || []
  if (!tokens.length) return first.toUpperCase()
  if (tokens[0].toLowerCase() === 'mygo') return 'MY'
  if (tokens.length >= 2 && tokens[0].length <= 3) return (tokens[0][0] + tokens[1][0]).toUpperCase()
  const tok = tokens[0]
  const upper = tok.slice(1).match(/[A-Z]/)
  return (tok[0] + (upper ? upper[0] : (tok[1] || ''))).toUpperCase()
}

function monogramTone(key) {
  let h = 2166136261
  const s = String(key || '')
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return Math.abs(h) % 6
}

export function normalizeCommunityData(raw) {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((c) => c && typeof c === 'object' && typeof c.name === 'string' && c.name.trim())
    .map((c, idx) => {
      const id = (typeof c.id === 'string' && /^[a-z0-9_-]+$/i.test(c.id)) ? c.id : `contributor-${idx + 1}`
      const items = Array.isArray(c.items) ? c.items.filter((it) => it && typeof it === 'object').map((it) => {
        const game = VALID_GAMES.has(it.game) ? it.game : 'eu5'
        const featured = Array.isArray(it.featured_entries)
          ? it.featured_entries.filter((fe) => fe && typeof fe.id === 'string' && typeof fe.kind === 'string')
          : []
        const listLink = (it.list_link && VALID_GAMES.has(it.list_link.game) && typeof it.list_link.kind === 'string')
          ? it.list_link
          : null
        const entryCount = Number.isFinite(it.entry_count)
          ? it.entry_count
          : (Array.isArray(it.entries) ? it.entries.length : 0)
        return {
          game,
          mod: typeof it.mod === 'string' ? it.mod : '',
          mod_id: typeof it.mod_id === 'string' ? it.mod_id : '',
          category: typeof it.category === 'string' ? it.category : 'entries',
          version: typeof it.version === 'string' ? it.version : '',
          en: typeof it.en === 'string' ? it.en : '',
          zh: typeof it.zh === 'string' ? it.zh : '',
          entry_count: entryCount,
          featured_entries: featured,
          list_link: listLink,
        }
      }) : []
      const gameSet = new Set()
      const modSet = new Set()
      for (const it of items) {
        gameSet.add(it.game)
        if (it.mod_id) modSet.add(it.mod_id)
      }
      if (Array.isArray(c.games)) {
        for (const g of c.games) if (VALID_GAMES.has(g)) gameSet.add(g)
      }
      if (Array.isArray(c.mods)) {
        for (const m of c.mods) if (typeof m === 'string' && m) modSet.add(m)
      }
      const games = COMMUNITY_FILTER_GAMES.filter((g) => gameSet.has(g))
      return {
        id,
        name: c.name.trim(),
        url: safeExternalUrl(c.url),
        platform: c.platform && typeof c.platform === 'object' ? c.platform : null,
        avatar: safeAvatarPath(c.avatar),
        monogram: (typeof c.monogram === 'string' && c.monogram.trim()) ? c.monogram.trim().slice(0, 3) : pickMonogram(c.name),
        games,
        mods: [...modSet],
        items,
      }
    })
}

export function communityStats(contributors) {
  const mods = new Set()
  const byGame = Object.fromEntries(COMMUNITY_FILTER_GAMES.map((g) => [g, 0]))
  for (const c of contributors) {
    for (const m of c.mods) mods.add(m)
    for (const g of c.games) if (g in byGame) byGame[g]++
  }
  return {
    total: contributors.length,
    modCount: mods.size || 8,
    byGame,
  }
}

export function communityJsonLd(contributors, lang, title, desc) {
  const info = LANG_MAP[lang] || LANG_MAP.en
  const t = ui(lang)
  const url = `${SITE}${communityPath(lang)}`
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${url}#page`,
        url,
        name: title,
        description: desc,
        inLanguage: info.bcp47,
        isPartOf: { '@id': `${SITE}/#website` },
        mainEntity: {
          '@type': 'ItemList',
          numberOfItems: contributors.length,
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: t.site, item: `${SITE}/${lang}/` },
          { '@type': 'ListItem', position: 2, name: title, item: url },
        ],
      },
    ],
  }
}

function renderItemLinks(it, lang, ct) {
  const chips = []
  for (const fe of it.featured_entries) {
    const g = VALID_GAMES.has(fe.game) ? fe.game : it.game
    const label = pickPair(fe.en, fe.zh, lang) || fe.id
    chips.push(`<a class="cw-chip" href="${entryPath(lang, g, fe.kind, fe.id)}">${esc(label)}</a>`)
  }
  if (it.list_link) {
    const g = it.list_link.game
    const k = it.list_link.kind
    const kLbl = kindLabel(k, lang)
    const lbl = it.entry_count > it.featured_entries.length
      ? ct.browseEntries(it.entry_count, kLbl)
      : ct.browseKind(kLbl)
    chips.push(`<a class="cw-chip cw-chip-more" href="${listPath(lang, g, k)}">${esc(lbl)} →</a>`)
  }
  return chips.length ? `<div class="cw-links">${chips.join('')}</div>` : ''
}

function renderCard(c, lang, ct) {
  const avatarHtml = c.avatar
    ? `<img class="cw-av" src="${esc(c.avatar)}" width="48" height="48" alt="${esc(c.name)}" loading="lazy" decoding="async" />`
    : `<span class="cw-av cw-mono cw-tone-${monogramTone(c.id)}" aria-hidden="true">${esc(c.monogram)}</span>`

  const nameHtml = c.url
    ? `<a class="cw-name-link" href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.name)}<span class="cw-ext" aria-hidden="true">↗</span></a>`
    : `<span class="cw-name-text">${esc(c.name)}</span>`

  const platText = c.platform ? pickPair(c.platform.en, c.platform.zh, lang) : ''
  const gameTags = c.games.map((g) => `<span class="cw-gtag cw-g-${g}">${esc(gameShort(g, lang))}</span>`).join('')
  const metaHtml = `<div class="cw-meta">${gameTags}${platText ? `<span class="cw-plat">${esc(platText)}</span>` : ''}</div>`

  const rowsHtml = c.items.map((it) => {
    const modLbl = it.mod_id ? modName(it.mod_id, lang) : ''
    const verHtml = it.version ? `<span class="cw-ver">v${esc(it.version)}</span>` : ''
    const headLine = (modLbl || verHtml)
      ? `<div class="cw-item-head">${modLbl ? `<span class="cw-mod">${esc(modLbl)}</span>` : ''}${verHtml}</div>`
      : ''
    const text = pickPair(it.en, it.zh, lang)
    const linksHtml = renderItemLinks(it, lang, ct)
    return `<li class="cw-item" data-item-game="${esc(it.game)}">${headLine}<p class="cw-desc">${esc(text)}</p>${linksHtml}</li>`
  }).join('')

  const wideCls = c.items.length >= 4 ? ' cw-card-wide' : ''
  return `<article class="cw-card${wideCls}" id="contributor-${esc(c.id)}" data-games="${esc(c.games.join(' '))}">`
    + `<header class="cw-card-head">${avatarHtml}<div class="cw-who"><h2>${nameHtml}</h2>${metaHtml}</div></header>`
    + `<ul class="cw-items">${rowsHtml}</ul>`
    + `</article>`
}

export function communityPageHtml(rawContributors, lang, { activeGame = '' } = {}) {
  const contributors = normalizeCommunityData(rawContributors)
  const stats = communityStats(contributors)
  const t = ui(lang)
  const ct = communityUi(lang)
  const initFilter = VALID_GAMES.has(activeGame) ? activeGame : 'all'

  const filterPills = [
    `<button type="button" class="cw-pill${initFilter === 'all' ? ' on' : ''}" data-cw-filter="all" aria-pressed="${initFilter === 'all'}">${esc(ct.all)} <span class="cw-cnt">${stats.total}</span></button>`,
    ...COMMUNITY_FILTER_GAMES
      .filter((g) => stats.byGame[g] > 0)
      .map((g) => `<button type="button" class="cw-pill${initFilter === g ? ' on' : ''}" data-cw-filter="${g}" aria-pressed="${initFilter === g}">${esc(gameShort(g, lang))} <span class="cw-cnt">${stats.byGame[g]}</span></button>`),
  ].join('')

  const cardsHtml = contributors.map((c) => renderCard(c, lang, ct)).join('')

  const inviteIco = '<svg class="cw-inv-ico" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 3.5a2.1 2.1 0 0 1 3 3L7.5 15.5l-4 1 1-4 9-9Z"/></svg>'

  return `<article class="article comm-wall" data-cw-wall="1" data-cw-init="${esc(initFilter)}">`
    + `<nav class="crumbs"><a href="/${lang}/">${esc(t.home)}</a><span>${esc(ct.title)}</span></nav>`
    + `<header class="cw-head">`
    + `<h1>${esc(ct.title)}</h1>`
    + `<div class="cw-stat">${esc(ct.stat(stats.total, stats.modCount))}</div>`
    + `</header>`
    + `<nav class="cw-filters" aria-label="${esc(ct.filterLabel)}">${filterPills}</nav>`
    + `<section class="cw-grid" aria-live="polite">${cardsHtml}</section>`
    + `<p class="cw-empty" hidden>${esc(ct.empty)}</p>`
    + `<aside class="cw-invite" role="note">`
    + `<div class="cw-inv-body">${inviteIco}<p>${esc(ct.inviteText)}</p></div>`
    + `<div class="cw-inv-act">`
    + `<a class="cw-inv-btn" href="/${lang}/">${esc(ct.inviteBrowse)}</a>`
    + `<a class="cw-inv-link" href="https://github.com/wangyufeng0615/paradox-lore/pulls" target="_blank" rel="noopener">${esc(ct.inviteQueue)} ↗</a>`
    + `</div></aside>`
    + `</article>`
}

export function communityMarkdown(rawContributors, lang) {
  const contributors = normalizeCommunityData(rawContributors)
  const stats = communityStats(contributors)
  const t = ui(lang)
  const ct = communityUi(lang)
  const lines = [
    `# ${ct.title} (${t.site})`,
    '',
    `- **Canonical**: ${SITE}${communityPath(lang)}`,
    `- **Summary**: ${ct.stat(stats.total, stats.modCount)}`,
    '',
  ]
  for (const c of contributors) {
    const plat = c.platform ? pickPair(c.platform.en, c.platform.zh, lang) : ''
    const who = c.url ? `[${c.name}](${c.url})` : c.name
    const games = c.games.map((g) => gameShort(g, lang)).join(', ')
    lines.push(`## ${who}${plat ? ` (${plat})` : ''}${games ? ` [${games}]` : ''}`)
    for (const it of c.items) {
      const modLbl = it.mod_id ? modName(it.mod_id, lang) : ''
      const ver = it.version ? `v${it.version}` : ''
      const prefix = [modLbl, ver].filter(Boolean).join(' ')
      const text = pickPair(it.en, it.zh, lang)
      lines.push(`- ${prefix ? `**${prefix}**: ` : ''}${text}`)
      if (it.featured_entries.length) {
        const links = it.featured_entries
          .map((fe) => `[${pickPair(fe.en, fe.zh, lang) || fe.id}](${SITE}${entryPath(lang, fe.game || it.game, fe.kind, fe.id)})`)
          .join(', ')
        lines.push(`  - ${links}`)
      }
    }
    lines.push('')
  }
  lines.push(`> ${ct.inviteText}`)
  return lines.join('\n')
}
