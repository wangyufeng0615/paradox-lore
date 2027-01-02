// Steam Workshop CTA & per-game EN/ZH Open Graph card routing helpers for lore.wangyufeng.org
import {
  SITE,
  CK3_EVENTS_MOD_ID,
  CK3_FIXES_MOD_ID,
  EU5_FIXES_MOD_ID,
  GAMES,
  MODS,
  ui,
  kindLabel,
  gameName,
  modName,
  fixUi,
  esc,
} from '../web/src/shared.js'

export const EU5_EVENTS_MOD_ID = '3864936534'
export const EVENT_MOD_IDS = { eu5: EU5_EVENTS_MOD_ID, ck3: CK3_EVENTS_MOD_ID }
export const FIXES_MOD_IDS = { ck3: CK3_FIXES_MOD_ID, eu5: EU5_FIXES_MOD_ID }

export const OG_WIDTH = 1200
export const OG_HEIGHT = 630
export const OG_TYPE = 'image/jpeg'
export const OG_SLUGS = new Set([
  'site',
  'eu5',
  'ck3',
  'v3',
  'eu4',
  'fixes',
  'eu5-events',
  'ck3-events',
])

export const STEAM_ICON = '<svg class="cta-ico" viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M11.98 2a10 10 0 0 0-9.95 9.1l5.35 2.21a2.84 2.84 0 0 1 1.6-.49l2.4-3.48v-.05a3.79 3.79 0 1 1 3.79 3.79h-.09l-3.42 2.44a2.84 2.84 0 0 1-5.65.43L2.2 14.37A10 10 0 1 0 11.98 2Zm-3.6 15.05-1.22-.5a2.14 2.14 0 0 0 3.93-1.15 2.14 2.14 0 0 0-2.14-2.14c-.3 0-.59.06-.86.18l1.26.52a1.57 1.57 0 1 1-1.2 2.9l.23.19Zm6.79-5.23a2.53 2.53 0 1 0 0-5.06 2.53 2.53 0 0 0 0 5.06Zm0-.63a1.9 1.9 0 1 1 0-3.8 1.9 1.9 0 0 1 0 3.8Z"/></svg>'

const DEFAULT_GAME_MOD = {
  eu5: '3838927963',
  ck3: '3846107142',
  v3: '3845677160',
  eu4: '3833082096',
}

export function steamWorkshopUrl(modId) {
  return `https://steamcommunity.com/sharedfiles/filedetails/?id=${modId}`
}

export function modFor(game, kind) {
  if (!game) return null
  if (kind === 'fixes') return FIXES_MOD_IDS[game] || null
  const g = GAMES[game]
  if (!g) return null
  if (kind) {
    for (const mid of g.mods || []) {
      if (Array.isArray(MODS[mid]?.kinds) && MODS[mid].kinds.includes(kind)) return mid
    }
    if (kind === 'event' && EVENT_MOD_IDS[game]) return EVENT_MOD_IDS[game]
    if (game === 'eu5' && kind === 'location') return '3830305546'
    if (game === 'eu5' && kind === 'character') return '3833397845'
  }
  return DEFAULT_GAME_MOD[game] || g.mods?.[0] || null
}

export function resolveEntryModId(entry, game, kind) {
  const explicit = entry?.meta?.mod ? String(entry.meta.mod) : ''
  return explicit || modFor(game, kind) || ''
}

export function steamSubscribeCtaHtml(modId, lang, { title = '' } = {}) {
  if (!modId) return ''
  const t = ui(lang)
  const label = t.subscribeSteam || t.workshop
  const titleAttr = title ? ` title="${esc(title)}"` : ''
  return `<a class="steam-cta" href="${steamWorkshopUrl(modId)}" target="_blank" rel="noopener"${titleAttr}>${STEAM_ICON}<span>${esc(label)}</span><span class="cta-ext" aria-hidden="true">↗</span></a>`
}

export function ogLangBucket(lang) {
  return lang === 'zh' ? 'zh' : 'en'
}

export function ogCardImage(slug, lang, alt = '') {
  const safeSlug = OG_SLUGS.has(slug) ? slug : 'site'
  const bucket = ogLangBucket(lang)
  const rel = `/og/${safeSlug}-${bucket}.jpg`
  return {
    url: `${SITE}${rel}`,
    rel,
    width: OG_WIDTH,
    height: OG_HEIGHT,
    type: OG_TYPE,
    alt: alt || ui(lang).site,
  }
}

export function siteOgImage(lang, alt = '') {
  return ogCardImage('site', lang, alt || ui(lang).site)
}

export function gameOgImage(game, lang, alt = '') {
  const slug = (game === 'eu5' || game === 'ck3' || game === 'v3' || game === 'eu4') ? game : 'site'
  const fallbackAlt = slug === 'site' ? ui(lang).site : `${gameName(slug, lang)} | ${ui(lang).site}`
  return ogCardImage(slug, lang, alt || fallbackAlt)
}

export function fixesOgImage(game, lang, alt = '') {
  const ft = fixUi(lang)
  const fallbackAlt = game ? `${ft.title} (${gameName(game, lang)})` : ft.title
  return ogCardImage('fixes', lang, alt || fallbackAlt)
}

export function eventCardOgImage(entry, game, kind, lang) {
  if (kind !== 'event') return null
  const slug = (game === 'eu5' || game === 'ck3') ? `${game}-events` : (game || 'site')
  const alt = entry?.name
    ? `${entry.name} (${gameName(game, lang)})`
    : `${kindLabel('event', lang)} (${gameName(game, lang)})`
  return ogCardImage(slug, lang, alt)
}

export function entryOgImage(entry, game, kind, lang) {
  if (kind === 'event') return eventCardOgImage(entry, game, kind, lang)
  const alt = entry?.name
    ? `${entry.name} (${gameName(game, lang)})`
    : `${gameName(game, lang)} | ${ui(lang).site}`
  return gameOgImage(game, lang, alt)
}

export function listPageOgImage(game, kind, lang) {
  if (kind === 'event' && (game === 'eu5' || game === 'ck3')) {
    return ogCardImage(`${game}-events`, lang, `${kindLabel('event', lang)} (${gameName(game, lang)})`)
  }
  return gameOgImage(game, lang, `${kindLabel(kind, lang)} (${gameName(game, lang)})`)
}

export function changelogOgImage(entry, lang) {
  if (!entry) {
    return siteOgImage(lang, `${ui(lang).changelog} | ${ui(lang).site}`)
  }
  const mid = String(entry.mod || '')
  const g = entry.game || MODS[mid]?.game || ''
  const title = lang === 'zh'
    ? (entry.title?.zh || entry.title?.en || '')
    : (entry.title?.en || entry.title?.zh || '')
  const mName = mid ? modName(mid, lang) : ''
  const alt = [title, mName].filter(Boolean).join(' | ') || ui(lang).changelog
  if (mid === CK3_FIXES_MOD_ID || mid === EU5_FIXES_MOD_ID || MODS[mid]?.showcase === 'fixes') {
    return ogCardImage('fixes', lang, alt)
  }
  if (mid === EU5_EVENTS_MOD_ID) return ogCardImage('eu5-events', lang, alt)
  if (mid === CK3_EVENTS_MOD_ID) return ogCardImage('ck3-events', lang, alt)
  return gameOgImage(g, lang, alt)
}
