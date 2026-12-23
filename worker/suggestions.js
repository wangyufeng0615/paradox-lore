import { GAME_LIST, LANG_SET, SITE, entryPath, gameKinds, stripLinks } from '../web/src/shared.js'
import { DEFAULT_GITHUB_REPO, applyPrLabels, buildContributionPayload, createContributionPr } from './github.js'

const ID_RE = /^[A-Za-z0-9_.-]{1,120}$/
const FORBIDDEN_NAME_RE = /[\r\n\x00-\x1f[\]`]/
const FORBIDDEN_TEXT_RE = /<\s*script\b|javascript:/i
const CATEGORIES = new Set(['correction', 'improvement', 'translation', 'bug', 'other'])
const PLATFORMS = new Set(['workshop', 'bilibili', 'reddit', 'github', 'wiki', 'other'])
const STATUSES = new Set(['pending', 'approved', 'rejected', 'applied'])
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000
const RATE_LIMIT_MAX = 5
const GLOBAL_PR_HOUR_CAP = 20
const GLOBAL_PR_DAY_CAP = 60
export const ALLOWED_HOSTNAMES = new Set(['lore.wangyufeng.org'])
export const EXPECTED_TURNSTILE_ACTION = 'turnstile-spin-v1'

const BASE_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
}

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), { status, headers: { ...BASE_HEADERS, ...extra } })
}

function cleanStr(v, maxLen) {
  if (typeof v !== 'string') return ''
  return v.replace(/\r\n/g, '\n').trim().slice(0, maxLen)
}

function cleanSingleLine(v, maxLen) {
  return cleanStr(v, maxLen).replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim()
}

function normalizeHttpUrl(raw, maxLen = 300) {
  const s = cleanSingleLine(raw, maxLen)
  if (!s) return ''
  try {
    const u = new URL(s)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    if (!u.hostname || u.hostname.includes(' ')) return null
    return u.toString()
  } catch {
    return null
  }
}

function parseSources(raw) {
  if (!raw) return []
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(/\r?\n/)
      : []
  const out = []
  const seen = new Set()
  for (const item of list) {
    const s = cleanSingleLine(item, 400)
    if (!s) continue
    const norm = normalizeHttpUrl(s, 400)
    if (!norm) return null
    if (!seen.has(norm)) {
      seen.add(norm)
      out.push(norm)
      if (out.length >= 5) break
    }
  }
  return out
}

function normalizeCompareText(s) {
  return String(s || '').replace(/\r\n/g, '\n').replace(/[ \t]+\n/g, '\n').trim()
}

// Collapse IPv6 addresses to /64 prefix so a single host cannot rotate interface IDs to bypass rate limits.
export function normalizeClientIp(ip) {
  const raw = String(ip || 'unknown').trim().toLowerCase()
  if (!raw.includes(':')) return raw
  const noZone = raw.split('%')[0]
  const [left, right] = noZone.split('::')
  const leftParts = left ? left.split(':').filter(Boolean) : []
  const rightParts = right ? right.split(':').filter(Boolean) : []
  const missing = 8 - (leftParts.length + rightParts.length)
  if (missing < 0) return raw
  const full = [...leftParts, ...Array(missing).fill('0'), ...rightParts].map((g) => g.padStart(4, '0'))
  return full.slice(0, 4).join(':') + '::/64'
}

function isAllowedOrigin(origin, reqHostname = '') {
  if (!origin) return true
  try {
    const u = new URL(origin)
    if (u.origin === SITE) return true
    const isLocalReq = reqHostname === 'localhost' || reqHostname === '127.0.0.1'
    if (isLocalReq && (u.hostname === 'localhost' || u.hostname === '127.0.0.1') && (u.protocol === 'http:' || u.protocol === 'https:')) {
      return true
    }
    return false
  } catch {
    return false
  }
}

async function sha256Hex(input) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export async function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false
  const enc = new TextEncoder()
  const [da, db] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(a)),
    crypto.subtle.digest('SHA-256', enc.encode(b)),
  ])
  if (typeof crypto.subtle.timingSafeEqual === 'function') {
    return crypto.subtle.timingSafeEqual(da, db)
  }
  const ua = new Uint8Array(da)
  const ub = new Uint8Array(db)
  let diff = 0
  for (let i = 0; i < ua.length; i++) diff |= ua[i] ^ ub[i]
  return diff === 0
}

async function isAuthorized(req, env) {
  const secret = env.SUGGESTIONS_ADMIN_TOKEN
  if (!secret) return false
  const auth = req.headers.get('Authorization') || ''
  if (!auth.startsWith('Bearer ')) return false
  return timingSafeEqual(auth.slice(7).trim(), secret)
}

export async function resolveClientIp(req, env) {
  const secret = (env?.LORE_PROXY_SECRET || '').trim()
  if (secret) {
    const hdrSecret = (req.headers.get('X-Lore-Proxy-Secret') || '').trim()
    const fwdIp = (req.headers.get('X-Lore-Client-IP') || '').trim()
    if (hdrSecret && fwdIp && fwdIp.length <= 64 && await timingSafeEqual(hdrSecret, secret)) {
      return fwdIp
    }
  }
  return req.headers.get('CF-Connecting-IP') || 'unknown'
}

export async function verifyTurnstile(env, token, ip) {
  const secret = (env.TURNSTILE_SECRET_KEY || '').trim()
  if (!secret) return { ok: true, skipped: true }
  if (!token || typeof token !== 'string' || token.length > 2048) {
    return { ok: false, error: 'Missing human verification token' }
  }
  try {
    const form = new URLSearchParams()
    form.set('secret', secret)
    form.set('response', token.trim())
    if (ip && ip !== 'unknown') form.set('remoteip', ip)
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) {
      return { ok: false, error: 'Verification service unavailable, please retry' }
    }
    const data = await res.json()
    if (!data?.success) {
      return { ok: false, error: 'Human verification failed, please retry' }
    }
    const hostname = typeof data.hostname === 'string' ? data.hostname.trim().toLowerCase() : ''
    if (!hostname || !ALLOWED_HOSTNAMES.has(hostname)) {
      return { ok: false, error: 'Human verification hostname mismatch' }
    }
    const action = typeof data.action === 'string' ? data.action.trim() : ''
    if (!action || action !== EXPECTED_TURNSTILE_ACTION) {
      return { ok: false, error: 'Human verification action mismatch' }
    }
    return { ok: true, skipped: false }
  } catch {
    return { ok: false, error: 'Verification service unavailable, please retry' }
  }
}

async function notifyBark(env, item) {
  const barkUrl = env.BARK_URL
  if (!barkUrl) return
  try {
    const base = barkUrl.replace(/\/+$/, '')
    const targetUrl = item.pr_url || `${SITE}${entryPath(item.lang, item.game, item.kind, item.entry_id)}`
    const creditNote = item.credit_consent && item.credit_name ? ` · 署名 ${item.credit_name}` : ' · 匿名'
    const prTag = item.pr_number ? ` PR #${item.pr_number}` : ''
    const title = `Wiki 编辑${prTag} · ${item.game.toUpperCase()} ${item.entry_name || item.entry_id}`
    const body = `[${item.category}/${item.lang}${creditNote}] ${item.reason || item.suggested_text.slice(0, 120)}`
    await fetch(base, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ title, body, url: targetUrl, group: 'lore-wiki' }),
      signal: AbortSignal.timeout(5000),
    })
  } catch {
    // Best-effort push; never fail submission on notification error.
  }
}

let schemaReady = false
const EXTRA_COLUMNS = [
  ['original_text', "TEXT NOT NULL DEFAULT ''"],
  ['sources_json', "TEXT NOT NULL DEFAULT '[]'"],
  ['credit_consent', 'INTEGER NOT NULL DEFAULT 1'],
  ['credit_platform', "TEXT NOT NULL DEFAULT 'workshop'"],
  ['credit_url', "TEXT NOT NULL DEFAULT ''"],
  ['mod_id', "TEXT NOT NULL DEFAULT ''"],
  ['pr_number', 'INTEGER'],
  ['pr_url', "TEXT NOT NULL DEFAULT ''"],
  ['pr_branch', "TEXT NOT NULL DEFAULT ''"],
]

async function ensureSchema(db) {
  if (schemaReady) return
  try {
    const info = await db.prepare('PRAGMA table_info(suggestions)').all()
    const existing = new Set((info.results || []).map((r) => r.name))
    for (const [col, def] of EXTRA_COLUMNS) {
      if (!existing.has(col)) {
        await db.prepare(`ALTER TABLE suggestions ADD COLUMN ${col} ${def}`).run()
      }
    }
    schemaReady = true
  } catch {
    // Allow retry on next request if D1 had a transient error.
  }
}

export async function handleSuggestionsApi(req, env, ctx, resolveEntry = null, buildGames = null) {
  const url = new URL(req.url)
  const path = url.pathname

  // Public editor runtime config: GET /_api/edit-config
  if (path === '/_api/edit-config') {
    if (req.method !== 'GET') return json({ ok: false, error: 'Method not allowed' }, 405, { Allow: 'GET' })
    const siteKey = (env.TURNSTILE_SITE_KEY || '').trim()
    const turnstileEnabled = Boolean(siteKey && (env.TURNSTILE_SECRET_KEY || '').trim())
    return json({
      ok: true,
      pr_enabled: Boolean((env.GITHUB_PR_TOKEN || '').trim()),
      turnstile_enabled: turnstileEnabled,
      turnstile_site_key: turnstileEnabled ? siteKey : '',
      github_repo: (env.GITHUB_REPO || DEFAULT_GITHUB_REPO).trim(),
    }, 200, { 'Cache-Control': 'public, max-age=60' })
  }

  if (!env.DB) {
    return json({ ok: false, error: 'Database binding not configured' }, 503)
  }
  await ensureSchema(env.DB)

  // Public submission endpoint: POST /_api/suggestions
  if (path === '/_api/suggestions') {
    if (req.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': SITE,
          'Access-Control-Allow-Methods': 'POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
          'Access-Control-Max-Age': '86400',
        },
      })
    }
    if (req.method !== 'POST') {
      return json({ ok: false, error: 'Method not allowed' }, 405, { Allow: 'POST, OPTIONS' })
    }

    const origin = req.headers.get('Origin') || ''
    if (origin && !isAllowedOrigin(origin, url.hostname)) {
      return json({ ok: false, error: 'Cross-origin submission not allowed' }, 403)
    }

    let body
    try {
      const raw = await req.text()
      if (raw.length > 32768) return json({ ok: false, error: 'Payload too large' }, 413)
      body = JSON.parse(raw)
    } catch {
      return json({ ok: false, error: 'Invalid JSON body' }, 400)
    }

    // Honeypot trap for bots
    if (typeof body?.website === 'string' && body.website.trim().length > 0) {
      return json({ ok: true, id: crypto.randomUUID(), mode: 'queued', status: 'pending', created_at: new Date().toISOString() }, 201)
    }

    const game = cleanStr(body?.game, 16).toLowerCase()
    const kind = cleanStr(body?.kind, 40)
    const entryId = cleanStr(body?.entry_id, 120)
    const lang = cleanStr(body?.lang, 16).toLowerCase()
    let entryName = cleanSingleLine(body?.entry_name, 160)
    const category = cleanStr(body?.category || 'correction', 24).toLowerCase()
    const suggestedText = cleanStr(body?.suggested_text, 6000)
    const reason = cleanStr(body?.reason, 1200)
    const contact = cleanSingleLine(body?.contact, 120)

    const hasExplicitConsent = typeof body?.credit_consent === 'boolean'
    const rawCreditName = cleanSingleLine(body?.credit_name ?? body?.author_name ?? '', 80)
    const creditConsent = hasExplicitConsent ? body.credit_consent : Boolean(rawCreditName)
    const creditPlatform = cleanStr(body?.credit_platform || 'workshop', 24).toLowerCase()
    const rawCreditUrl = cleanSingleLine(body?.credit_url || '', 300)

    if (!GAME_LIST.includes(game)) return json({ ok: false, error: 'Invalid game' }, 400)
    if (!gameKinds(game, buildGames).includes(kind)) return json({ ok: false, error: 'Invalid kind for game' }, 400)
    if (!ID_RE.test(entryId)) return json({ ok: false, error: 'Invalid entry_id' }, 400)
    if (!LANG_SET.has(lang)) return json({ ok: false, error: 'Invalid lang' }, 400)
    if (!CATEGORIES.has(category)) return json({ ok: false, error: 'Invalid category' }, 400)
    if (suggestedText.length < 5) return json({ ok: false, error: 'Suggested text must be at least 5 characters' }, 400)
    if (FORBIDDEN_TEXT_RE.test(suggestedText)) return json({ ok: false, error: 'Suggested text contains forbidden markup' }, 400)

    const sources = parseSources(body?.sources)
    if (sources === null) {
      return json({ ok: false, error: 'Reference sources must be valid http(s) URLs' }, 400)
    }

    let creditName = ''
    let creditUrl = ''
    let finalPlatform = 'anonymous'
    if (creditConsent) {
      if (!rawCreditName) {
        return json({ ok: false, error: 'Display name is required when public credit is enabled' }, 400)
      }
      if (FORBIDDEN_NAME_RE.test(rawCreditName)) {
        return json({ ok: false, error: 'Display name cannot contain brackets or backticks' }, 400)
      }
      if (!PLATFORMS.has(creditPlatform)) {
        return json({ ok: false, error: 'Invalid credit platform' }, 400)
      }
      const normUrl = normalizeHttpUrl(rawCreditUrl, 300)
      if (normUrl === null) {
        return json({ ok: false, error: 'Credit profile URL must start with http:// or https://' }, 400)
      }
      creditName = rawCreditName
      creditUrl = normUrl
      finalPlatform = creditPlatform
    }

    const ip = await resolveClientIp(req, env)
    // Verify Turnstile when configured
    const tsCheck = await verifyTurnstile(env, body?.cf_turnstile_response, ip)
    if (!tsCheck.ok) {
      return json({ ok: false, error: tsCheck.error }, 403)
    }

    // Resolve authoritative entry from static site assets when available
    let originalText = cleanStr(body?.original_text, 6000)
    let modId = cleanSingleLine(body?.mod_id, 32)
    if (typeof resolveEntry === 'function') {
      const liveEntry = await resolveEntry(game, kind, entryId, lang).catch(() => null)
      if (!liveEntry) {
        return json({ ok: false, error: 'Entry not found' }, 404)
      }
      entryName = liveEntry.name || entryName || entryId
      modId = String(liveEntry.meta?.mod || modId || '')
      originalText = stripLinks(liveEntry.text || '').trim()
    }

    if (originalText && normalizeCompareText(originalText) === normalizeCompareText(suggestedText)) {
      return json({ ok: false, error: 'No changes detected compared to current entry text' }, 400)
    }

    // Sliding-window per-IP (/64 for IPv6) rate limit
    const normIp = normalizeClientIp(ip)
    const ipHash = (await sha256Hex(`${normIp}:${env.SUGGESTIONS_ADMIN_TOKEN || 'lore-salt'}`)).slice(0, 32)
    const nowMs = Date.now()
    const sinceIso = new Date(nowMs - RATE_LIMIT_WINDOW_MS).toISOString()
    const rateRow = await env.DB.prepare(
      'SELECT COUNT(*) AS cnt FROM suggestions WHERE ip_hash = ? AND created_at >= ?'
    ).bind(ipHash, sinceIso).first()
    if ((rateRow?.cnt || 0) >= RATE_LIMIT_MAX) {
      return json({ ok: false, error: 'Rate limit exceeded, please try again later' }, 429)
    }

    const now = new Date(nowMs).toISOString()
    const id = crypto.randomUUID()
    const ua = cleanStr(req.headers.get('User-Agent') || '', 200)

    const payload = buildContributionPayload({
      id,
      createdAt: now,
      game,
      kind,
      entryId,
      lang,
      entryName,
      modId,
      category,
      originalText,
      suggestedText,
      reason,
      sources,
      creditConsent,
      creditName,
      creditPlatform: finalPlatform,
      creditUrl,
    })

    // Global PR flood circuit-breaker: fall back to D1 queue if hourly/daily PR cap reached.
    let prInfo = null
    let adminNote = ''
    if ((env.GITHUB_PR_TOKEN || '').trim()) {
      const hourAgo = new Date(nowMs - 60 * 60 * 1000).toISOString()
      const dayAgo = new Date(nowMs - 24 * 60 * 60 * 1000).toISOString()
      const [hRow, dRow] = await Promise.all([
        env.DB.prepare('SELECT COUNT(*) AS cnt FROM suggestions WHERE pr_number IS NOT NULL AND created_at >= ?').bind(hourAgo).first(),
        env.DB.prepare('SELECT COUNT(*) AS cnt FROM suggestions WHERE pr_number IS NOT NULL AND created_at >= ?').bind(dayAgo).first(),
      ])
      if ((hRow?.cnt || 0) >= GLOBAL_PR_HOUR_CAP || (dRow?.cnt || 0) >= GLOBAL_PR_DAY_CAP) {
        adminNote = 'global_pr_cap_reached: queued in D1'
      } else {
        try {
          prInfo = await createContributionPr(env, payload)
          if (prInfo?.pr_number && prInfo.labels?.length) {
            ctx.waitUntil(applyPrLabels(env, prInfo.pr_number, prInfo.labels))
          }
        } catch (err) {
          adminNote = `github_pr_error: ${String(err?.message || err).slice(0, 240)}`
        }
      }
    }

    await env.DB.prepare(
      `INSERT INTO suggestions (
        id, game, kind, entry_id, lang, entry_name, category,
        suggested_text, reason, author_name, contact,
        status, admin_note, ip_hash, user_agent, created_at, updated_at,
        original_text, sources_json, credit_consent, credit_platform, credit_url,
        mod_id, pr_number, pr_url, pr_branch
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      id, game, kind, entryId, lang, entryName, category,
      suggestedText, reason, creditName, contact,
      adminNote, ipHash, ua, now, now,
      originalText, JSON.stringify(sources), creditConsent ? 1 : 0, finalPlatform, creditUrl,
      modId, prInfo?.pr_number ?? null, prInfo?.pr_url || '', prInfo?.pr_branch || ''
    ).run()

    ctx.waitUntil(notifyBark(env, {
      id, game, kind, entry_id: entryId, lang, entry_name: entryName,
      category, suggested_text: suggestedText, reason,
      credit_consent: creditConsent, credit_name: creditName,
      pr_number: prInfo?.pr_number || null, pr_url: prInfo?.pr_url || '',
    }))

    return json({
      ok: true,
      id,
      mode: prInfo ? 'pr' : 'queued',
      pr_number: prInfo?.pr_number || null,
      pr_url: prInfo?.pr_url || '',
      pr_branch: prInfo?.pr_branch || '',
      file_path: prInfo?.file_path || '',
      credit: payload.credit,
      status: 'pending',
      created_at: now,
    }, 201)
  }

  // Admin endpoints: /_api/admin/suggestions[/:id]
  if (path === '/_api/admin/suggestions' || path.startsWith('/_api/admin/suggestions/')) {
    if (!(await isAuthorized(req, env))) {
      return json({ ok: false, error: 'Unauthorized' }, 401, { 'WWW-Authenticate': 'Bearer' })
    }

    if (path === '/_api/admin/suggestions') {
      if (req.method !== 'GET') return json({ ok: false, error: 'Method not allowed' }, 405)
      const status = cleanStr(url.searchParams.get('status') || '', 24).toLowerCase()
      const game = cleanStr(url.searchParams.get('game') || '', 16).toLowerCase()
      const entryId = cleanStr(url.searchParams.get('entry_id') || '', 120)
      const limit = Math.min(200, Math.max(1, Number(url.searchParams.get('limit')) || 50))
      const offset = Math.max(0, Number(url.searchParams.get('offset')) || 0)

      const where = []
      const binds = []
      if (status && STATUSES.has(status)) { where.push('status = ?'); binds.push(status) }
      if (game && GAME_LIST.includes(game)) { where.push('game = ?'); binds.push(game) }
      if (entryId) { where.push('entry_id = ?'); binds.push(entryId) }
      const clause = where.length ? `WHERE ${where.join(' AND ')}` : ''

      const [listRes, countRes] = await Promise.all([
        env.DB.prepare(
          `SELECT id, game, kind, entry_id, lang, entry_name, category, suggested_text, reason,
                  author_name, contact, status, admin_note, created_at, updated_at,
                  credit_consent, credit_platform, credit_url, sources_json, mod_id,
                  pr_number, pr_url, pr_branch
           FROM suggestions ${clause}
           ORDER BY created_at DESC LIMIT ? OFFSET ?`
        ).bind(...binds, limit, offset).all(),
        env.DB.prepare(`SELECT COUNT(*) AS total FROM suggestions ${clause}`).bind(...binds).first(),
      ])

      return json({
        ok: true,
        total: countRes?.total || 0,
        limit,
        offset,
        items: listRes.results || [],
      })
    }

    const id = path.slice('/_api/admin/suggestions/'.length)
    if (!id || id.includes('/')) return json({ ok: false, error: 'Invalid suggestion id' }, 400)

    if (req.method === 'GET') {
      const row = await env.DB.prepare(
        `SELECT id, game, kind, entry_id, lang, entry_name, category, original_text, suggested_text, reason,
                sources_json, author_name, contact, credit_consent, credit_platform, credit_url,
                mod_id, pr_number, pr_url, pr_branch, status, admin_note, created_at, updated_at
         FROM suggestions WHERE id = ?`
      ).bind(id).first()
      if (!row) return json({ ok: false, error: 'Not found' }, 404)
      return json({ ok: true, item: row })
    }

    if (req.method === 'PATCH') {
      let body
      try { body = await req.json() } catch { return json({ ok: false, error: 'Invalid JSON body' }, 400) }
      const updates = []
      const binds = []
      if (body?.status !== undefined) {
        const s = cleanStr(body.status, 24).toLowerCase()
        if (!STATUSES.has(s)) return json({ ok: false, error: 'Invalid status' }, 400)
        updates.push('status = ?'); binds.push(s)
      }
      if (body?.admin_note !== undefined) {
        updates.push('admin_note = ?'); binds.push(cleanStr(body.admin_note, 2000))
      }
      if (!updates.length) return json({ ok: false, error: 'Nothing to update' }, 400)
      const now = new Date().toISOString()
      updates.push('updated_at = ?'); binds.push(now, id)
      const res = await env.DB.prepare(`UPDATE suggestions SET ${updates.join(', ')} WHERE id = ?`).bind(...binds).run()
      if (!res.meta?.changes) return json({ ok: false, error: 'Not found' }, 404)
      return json({ ok: true, id, updated_at: now })
    }

    return json({ ok: false, error: 'Method not allowed' }, 405, { Allow: 'GET, PATCH' })
  }

  return json({ ok: false, error: 'API route not found' }, 404)
}
