// H2O 的 P 社 Mod 百科前端（双层地图 + 极速软导航 + 全场景加载动效）：
//  1. 顶部进度条 (#nprog) + 地图顶边流光条 (.map-prog) + 内联微调器 + 骨架屏
//  2. 客户端软导航 (?frag=1) + 64 页内存 LRU 缓存 + 65ms 悬停预取（悬停 EU5 顺手预热地图引擎）
//  3. 双层 EU5 矢量地图：低缩放融合瓦片（~122 KB）秒开，高缩放按需拉取精细地块；
//     切文化/宗教仅需 32 KB map-meta.json + 融合瓦片，完全摆脱 483 KB idx-map 税
//  4. 彻底修复软导航切入 EU5 时 .map-preview 滞留遮盖画布的 bug，无缝淡出交接
import { DEFAULT_CENTER, defaultMapZoom, PICK_COORD_SCALE, groupColors, hash, hsl } from './map-data.js'
import { mountTable } from './table.js'
import { EU5_MAP_LOC_RE as LOC_PATH_RE, classifyNavigation, createViewStateStore } from './nav-state.js'
import {
  GAME_LIST, GAMES, ui, kindLabel, fieldLabel, gameShort,
  esc, entryPath, listPath, effectiveLang,
} from './shared.js'

const DATA = document.documentElement.dataset.data || '/data'
const LANG = document.documentElement.dataset.lang || 'zh'
const T = ui(LANG)
const $ = (s, r = document) => r.querySelector(s)

const fetchWithRetry = async (url, { priority = 'auto', timeoutMs = 12000, retries = 2 } = {}) => {
  let lastErr = null
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), timeoutMs)
    try {
      const res = await fetch(url, { priority, signal: ctrl.signal })
      if (res.ok || (res.status >= 400 && res.status < 500)) return res
      lastErr = new Error(`HTTP ${res.status}`)
    } catch (e) {
      lastErr = e
    } finally {
      clearTimeout(timer)
    }
    if (attempt < retries) await new Promise((r) => setTimeout(r, 400 * (attempt + 1) ** 2))
  }
  throw lastErr || new Error('Fetch failed')
}

const fetchJson = async (rel, priority = 'auto') => {
  const res = await fetchWithRetry(`${DATA}/${rel}`, { priority, timeoutMs: 12000, retries: 2 })
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${rel}`)
  return res.json()
}

// ---------- 1. 仅拉丁/西里尔语种空闲后懒加载轻量衬线字体，CJK 0 字节字体税 ----------
if (!['zh', 'ja', 'ko'].includes(LANG)) {
  const loadLatinFonts = () => { void import('./fonts-en.css').catch(() => {}) }
  if ('requestIdleCallback' in window) requestIdleCallback(loadLatinFonts, { timeout: 2500 })
  else setTimeout(loadLatinFonts, 1200)
}

// ---------- 2. 顶部加载进度条 (#nprog) ----------
const nprog = document.createElement('div')
nprog.id = 'nprog'
document.body.appendChild(nprog)
let progTimer = null
let progActive = 0

function progStart() {
  progActive++
  clearTimeout(progTimer)
  nprog.classList.remove('done')
  nprog.style.opacity = '1'
  nprog.style.transform = 'scaleX(0.18)'
  requestAnimationFrame(() => {
    if (progActive > 0) nprog.style.transform = 'scaleX(0.76)'
  })
}

function progDone() {
  progActive = Math.max(0, progActive - 1)
  if (progActive > 0) return
  nprog.style.transform = 'scaleX(1)'
  nprog.classList.add('done')
  clearTimeout(progTimer)
  progTimer = setTimeout(() => {
    if (progActive === 0) {
      nprog.style.opacity = '0'
      nprog.style.transform = 'scaleX(0)'
    }
  }, 240)
}

// ---------- 3. 11 语切换器 ----------
const langSel = $('#lang-sel')
if (langSel) {
  langSel.addEventListener('change', () => {
    progStart()
    const next = langSel.value
    document.cookie = `lang=${next}; path=/; max-age=31536000; SameSite=Lax`
    const rest = location.pathname.replace(/^\/[a-z]{2}/, '') || '/'
    location.href = `/${next}${rest}${location.search}${location.hash}`
  })
}

// ---------- 4. 按游戏分片跨四作搜索 ----------
const qInput = $('#q')
const qBox = $('#results')
const searchReqs = new Map()
const searchData = new Map()
const searchErrors = new Set()
let searchGameFilter = 'all'

function loadSearchGame(g, priority = 'high') {
  if (searchData.has(g)) return Promise.resolve(searchData.get(g))
  if (searchReqs.has(g)) return searchReqs.get(g)
  searchErrors.delete(g)
  const req = fetchJson(`search/${g}/${LANG}.json`, priority).then((d) => {
    const n = d.rows.length
    const lcPri = new Array(n)
    const lcAlt = new Array(n)
    const lcId = new Array(n)
    for (let i = 0; i < n; i++) {
      const r = d.rows[i]
      lcId[i] = (r[1] || '').toLowerCase()
      lcPri[i] = (r[2] || '').toLowerCase()
      lcAlt[i] = (r[3] || '').toLowerCase()
    }
    const shard = { game: g, kinds: d.kinds, rows: d.rows, lcPri, lcAlt, lcId }
    searchData.set(g, shard)
    searchErrors.delete(g)
    return shard
  }).catch((e) => {
    searchReqs.delete(g)
    searchErrors.add(g)
    throw e
  })
  searchReqs.set(g, req)
  return req
}

let searchWarmKey = ''
let searchActiveIdx = -1

function warmSearch() {
  const cur = document.documentElement.dataset.game || 'eu5'
  const order = searchGameFilter !== 'all' ? [searchGameFilter] : [cur, ...GAME_LIST.filter((g) => g !== cur)]
  const missing = order.filter((g) => !searchData.has(g) && !searchReqs.has(g))
  if (!missing.length) return
  const key = missing.join(',')
  if (searchWarmKey === key) return
  searchWarmKey = key
  const [first, ...rest] = missing
  const refresh = () => { if (qInput && !qBox.hidden && qInput.value.trim()) renderSearch() }
  void loadSearchGame(first, 'high').then(() => {
    refresh()
    let chain = Promise.resolve()
    for (const g of rest) {
      chain = chain.then(() => loadSearchGame(g, 'low').then(refresh).catch(refresh))
    }
    return chain
  }).catch(refresh).finally(() => { if (searchWarmKey === key) searchWarmKey = '' })
}

function setSearchActive(idx) {
  const links = [...qBox.querySelectorAll('a[href]')]
  if (!links.length) { searchActiveIdx = -1; return }
  searchActiveIdx = ((idx % links.length) + links.length) % links.length
  links.forEach((a, i) => {
    const on = i === searchActiveIdx
    a.classList.toggle('active', on)
    a.setAttribute('aria-selected', on ? 'true' : 'false')
    if (on) a.scrollIntoView({ block: 'nearest' })
  })
}

function renderSearch() {
  if (!qInput || !qBox) return
  const q = qInput.value.trim().toLowerCase()
  searchActiveIdx = -1
  if (!q) { qBox.hidden = true; return }
  qBox.hidden = false
  warmSearch()
  const targets = searchGameFilter === 'all' ? GAME_LIST : [searchGameFilter]
  const loaded = targets.map((g) => searchData.get(g)).filter(Boolean)
  const failed = targets.filter((g) => searchErrors.has(g) && !searchData.has(g))
  const inflight = targets.some((g) => searchReqs.has(g) && !searchData.has(g))
  const retryLbl = LANG === 'zh' ? '网络较慢，加载超时，点击重试' : 'Loading timed out — Retry'
  if (!loaded.length) {
    qBox.innerHTML = failed.length && !inflight
      ? `<div class="empty"><button type="button" data-search-retry="1">${esc(retryLbl)}</button></div>`
      : `<div class="empty"><span class="spin-inline"></span>${esc(T.loading)}…</div>`
    return
  }
  const terms = q.split(/\s+/).filter(Boolean)
  const multi = terms.length > 1
  const exact = [], prefix = [], sub = []
  for (const sh of loaded) {
    const { game, kinds, rows, lcPri, lcAlt, lcId } = sh
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i]
      const pri = lcPri[i], alt = lcAlt[i], idl = lcId[i]
      if (!multi) {
        if (pri === q || alt === q || idl === q) exact.push([game, kinds[r[0]], r[1], r[2], r[3] || ''])
        else if (pri.startsWith(q) || alt.startsWith(q)) { if (prefix.length < 50) prefix.push([game, kinds[r[0]], r[1], r[2], r[3] || '']) }
        else if (pri.includes(q) || alt.includes(q) || idl.includes(q)) { if (sub.length < 50) sub.push([game, kinds[r[0]], r[1], r[2], r[3] || '']) }
      } else {
        let ok = true
        for (let t = 0; t < terms.length; t++) {
          const term = terms[t]
          if (!pri.includes(term) && !alt.includes(term) && !idl.includes(term)) { ok = false; break }
        }
        if (ok) {
          if (pri.startsWith(terms[0]) || alt.startsWith(terms[0])) { if (prefix.length < 50) prefix.push([game, kinds[r[0]], r[1], r[2], r[3] || '']) }
          else if (sub.length < 50) sub.push([game, kinds[r[0]], r[1], r[2], r[3] || ''])
        }
      }
    }
  }
  const hits = exact.concat(prefix, sub).slice(0, 40)
  const tabs = ['all', ...GAME_LIST].map((g) => {
    const lbl = g === 'all' ? T.allGames : gameShort(g, LANG)
    return `<button type="button" data-sg="${g}" class="${searchGameFilter === g ? 'on' : ''}">${esc(lbl)}</button>`
  }).join('')
  const pending = loaded.length < targets.length && inflight
  const statusTail = pending
    ? `<div class="empty"><span class="spin-inline"></span>${esc(T.loading)}…</div>`
    : (failed.length ? `<div class="empty"><button type="button" data-search-retry="1">${esc(retryLbl)}</button></div>` : '')
  const listHtml = hits.length
    ? hits.map(([g, k, id, pri, alt]) => `<a href="${entryPath(LANG, g, k, id)}" role="option" aria-selected="false">`
        + `<span class="sg sg-${g}">${esc(gameShort(g, LANG))}</span>`
        + `<span class="sn">${esc(pri)}</span>`
        + (alt ? `<span class="alt">${esc(alt)}</span>` : '')
        + `<span class="k">${esc(kindLabel(k, LANG))}</span>`
        + `</a>`).join('')
      + statusTail
    : (statusTail || `<div class="empty">${esc(T.noresult)}</div>`)
  qBox.innerHTML = `<div class="sbar">${tabs}</div>${listHtml}`
}

if (qInput && qBox) {
  let st
  qInput.addEventListener('focus', () => { warmSearch(); if (qInput.value.trim()) renderSearch() })
  qInput.addEventListener('input', () => { clearTimeout(st); st = setTimeout(renderSearch, 50) })
  qInput.addEventListener('keydown', (e) => {
    if (qBox.hidden) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSearchActive(searchActiveIdx + 1)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSearchActive(searchActiveIdx <= 0 ? -1 : searchActiveIdx - 1)
    } else if (e.key === 'Enter') {
      const links = [...qBox.querySelectorAll('a[href]')]
      const chosen = links[searchActiveIdx >= 0 ? searchActiveIdx : 0]
      if (chosen) {
        e.preventDefault()
        qBox.hidden = true
        void softNav(chosen.getAttribute('href'))
      }
    }
  })
  qBox.addEventListener('click', (e) => {
    const r = e.target.closest('button[data-search-retry]')
    if (r) { e.preventDefault(); searchErrors.clear(); searchWarmKey = ''; renderSearch(); qInput.focus(); return }
    const b = e.target.closest('button[data-sg]')
    if (b) { e.preventDefault(); searchGameFilter = b.dataset.sg; renderSearch(); qInput.focus(); return }
    const a = e.target.closest('a[href]')
    if (a) qBox.hidden = true
  })
  document.addEventListener('click', (e) => { if (!e.target.closest('.search')) qBox.hidden = true })
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { qBox.hidden = true; return }
    if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const tag = document.activeElement?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable) return
      if (document.body.classList.contains('ed-open')) return
      e.preventDefault()
      qInput.focus()
      qInput.select()
    }
  })
}

// ---------- 5. 随机条目（支持总首页跨四作随机 + 单游戏分片秒开） ----------
document.addEventListener('click', async (e) => {
  const randBtn = e.target.closest('[data-random]')
  if (!randBtn) return
  e.preventDefault()
  progStart()
  let g = randBtn.dataset.random || document.documentElement.dataset.game || 'all'
  if (g === 'all') g = GAME_LIST[Math.floor(Math.random() * GAME_LIST.length)]
  try {
    const sh = await loadSearchGame(g, 'high')
    if (!sh.rows.length) return
    const r = sh.rows[Math.floor(Math.random() * sh.rows.length)]
    await softNav(entryPath(LANG, g, sh.kinds[r[0]], r[1]))
  } finally { progDone() }
})

// ---------- 6. 多语种译名缓存 + 单类目轻量表加载 ----------
const nameCache = new Map()
async function loadLangNames(game) {
  const eff = effectiveLang(game, LANG)
  if (eff === 'en' || eff === 'zh' || game === 'eu4') return null
  const key = `${game}:${eff}`
  if (!nameCache.has(key)) nameCache.set(key, fetchJson(`names/${game}/${eff}.json`).catch(() => ({})))
  return nameCache.get(key)
}

const tblCache = new Map()
const loadTableShard = (game, kind) => {
  const k = `${game}:${kind}`
  if (!tblCache.has(k)) {
    tblCache.set(k, fetchJson(`tbl/${game}/${kind}.json`, 'high').catch((e) => { tblCache.delete(k); throw e }))
  }
  return tblCache.get(k)
}

function skeletonHtml() {
  return `<div class="skel-wrap" aria-busy="true"><div class="skel-bar"></div>${'<div class="skel-row"></div>'.repeat(8)}</div>`
}

let activeTableCtrl = null

async function initTable(root = document, savedTableState = null) {
  const hubEl = $('article.hub[data-list-game]', root)
  if (!hubEl) return
  const g = hubEl.dataset.listGame
  const k = hubEl.dataset.listKind
  const slot = $('#table-slot', hubEl)
  if (!slot) return
  if (!slot.firstElementChild) slot.innerHTML = skeletonHtml()
  const isZh = LANG === 'zh'
  const pick2 = (en, zh) => (isZh ? (zh || en) : (en || zh))
  const pickLocal = (nmMap, kind, id, en, zh) => {
    const loc = nmMap?.[kind]?.[id]
    if (loc) return [loc, en !== loc ? en : '']
    return isZh ? [zh || en, en !== zh ? en : ''] : [en || zh, zh !== en ? zh : '']
  }

  progStart()
  try {
    const [raw, nmMap] = await Promise.all([loadTableShard(g, k), loadLangNames(g)])
    if (!slot.isConnected) return
    let cols, rows, minWidth = null
    if (g === 'eu5' && k === 'location') {
      minWidth = 840
      cols = [
        { label: kindLabel('location', LANG), width: '19%' }, { label: isZh ? 'English' : 'Alt', width: '19%' },
        { label: fieldLabel('owner', LANG), width: '15%' }, { label: fieldLabel('culture', LANG), width: '15%' },
        { label: fieldLabel('religion', LANG), width: '13%' }, { label: fieldLabel('region', LANG) },
      ]
      rows = raw.rows.map((l) => {
        const en = l[1] === 0 ? keyName(l[0]) : l[1]
        const [pri, alt] = pickLocal(nmMap, 'location', l[0], en, l[2])
        const ow = l[3] >= 0 ? pick2(raw.owner[l[3]][0], raw.owner[l[3]][1]) : ''
        const cu = l[4] >= 0 ? pick2(raw.culture[l[4]][0], raw.culture[l[4]][1]) : ''
        const re = l[5] >= 0 ? pick2(raw.religion[l[5]][0], raw.religion[l[5]][1]) : ''
        const wh = raw.where[l[6]] ? (isZh ? raw.where[l[6]][1] : raw.where[l[6]][0]) : ''
        const v = [pri, alt, ow, cu, re, wh]
        return { href: entryPath(LANG, 'eu5', 'location', l[0]), v, hay: v.join(' ').toLowerCase() + ' ' + l[0] }
      })
    } else if (g === 'eu5' && k === 'character') {
      minWidth = 840
      cols = [
        { label: kindLabel('character', LANG), width: '22%' }, { label: isZh ? 'English' : 'Alt', width: '20%' },
        { label: fieldLabel('life', LANG), width: '13%' }, { label: fieldLabel('country', LANG), width: '16%' },
        { label: fieldLabel('dynasty', LANG), width: '15%' }, { label: fieldLabel('culture', LANG) },
      ]
      rows = raw.rows.map((c) => {
        const [pri, alt] = pickLocal(nmMap, 'character', c[0], c[1], c[2])
        const cn = c[3] >= 0 ? pick2(raw.tags[c[3]][0], raw.tags[c[3]][1]) : ''
        const dy = c[5] >= 0 ? pick2(raw.pairs[c[5]][0], raw.pairs[c[5]][1]) : ''
        const cu = c[6] >= 0 ? pick2(raw.pairs[c[6]][0], raw.pairs[c[6]][1]) : ''
        const v = [pri, alt, c[4] || '', cn, dy, cu]
        return { href: entryPath(LANG, 'eu5', 'character', c[0]), v, hay: v.join(' ').toLowerCase() + ' ' + c[0] }
      })
    } else if (g === 'eu5' && k === 'event') {
      const packCnt = new Map(), eraCnt = new Map()
      for (const r of raw.rows) {
        packCnt.set(r[3], (packCnt.get(r[3]) || 0) + 1)
        eraCnt.set(r[4], (eraCnt.get(r[4]) || 0) + 1)
      }
      const facets = [
        {
          type: 'pills', key: 'p', label: fieldLabel('region_pack', LANG),
          options: [
            ['', T.evAllPacks || (isZh ? '全部' : 'All'), raw.rows.length],
            ...raw.packs.map((p, idx) => [String(idx), isZh ? p[1] : p[2], packCnt.get(idx) || 0]).filter((x) => x[2] > 0),
          ],
        },
        {
          type: 'select', key: 'e', label: fieldLabel('era', LANG),
          options: [
            ['', T.evAllEras || (isZh ? '全部时期' : 'All eras'), raw.rows.length],
            ...raw.eras.map((e, idx) => [String(idx), isZh ? e[1] : e[2], eraCnt.get(idx) || 0]).filter((x) => x[2] > 0),
          ],
        },
      ]
      cols = [
        { label: '', thumb: true, width: '78px' },
        { label: kindLabel('event', LANG), primary: true, width: '23%' },
        { label: fieldLabel('region_pack', LANG), width: '13%' },
        { label: fieldLabel('era', LANG), width: '10%' },
        { label: fieldLabel('country', LANG), width: '16%' },
        { label: fieldLabel('artwork', LANG) },
      ]
      rows = raw.rows.map((r) => {
        const [pri, alt] = pickLocal(nmMap, 'event', r[0], r[1], r[2])
        const pk = raw.packs[r[3]] ? (isZh ? raw.packs[r[3]][1] : raw.packs[r[3]][2]) : ''
        const yr = r[5] || (raw.eras[r[4]] ? (isZh ? raw.eras[r[4]][1] : raw.eras[r[4]][2]) : '')
        const tags = isZh ? (r[7] || r[6] || '') : (r[6] || r[7] || '')
        const artTitle = isZh ? (r[9] || r[8] || '') : (r[8] || r[9] || '')
        const artist = isZh ? (r[11] || r[10] || '') : (r[10] || r[11] || '')
        const artDisp = artist ? `${artTitle} · ${artist}` : artTitle
        const thumb = r[12] ? `${DATA}/art/${encodeURIComponent(r[12])}.webp` : ''
        const v = [thumb, pri, pk, yr, tags, artDisp]
        const hay = [pri, alt, r[1], r[2], pk, yr, r[6], r[7], r[8], r[9], r[10], r[11], r[0]].filter(Boolean).join(' ').toLowerCase()
        return { href: entryPath(LANG, 'eu5', 'event', r[0]), v, f: { p: r[3], e: r[4] }, hay }
      })
      activeTableCtrl = mountTable(slot, {
        cols, rows, lang: LANG, onNavigate: softNav, facets,
        searchPlaceholder: T.evSearchPlaceholder || (isZh ? '搜索事件名、国家、年份、画作或画家…' : 'Search events, countries, years, paintings, or artists…'),
        initialSortCol: 1, rowHeight: 38, minWidth: 920, initialState: savedTableState,
      })
      return
    } else if (g === 'ck3' && k === 'event') {
      const packCnt = new Map(), eraCnt = new Map(), trackCnt = new Map()
      for (const r of raw.rows) {
        packCnt.set(r[3], (packCnt.get(r[3]) || 0) + 1)
        eraCnt.set(r[4], (eraCnt.get(r[4]) || 0) + 1)
        trackCnt.set(r[6], (trackCnt.get(r[6]) || 0) + 1)
      }
      const facets = [
        {
          type: 'pills', key: 'p', label: fieldLabel('region_pack', LANG),
          options: [
            ['', T.evAllPacks || (isZh ? '全部' : 'All'), raw.rows.length],
            ...raw.packs.map((p, idx) => [String(idx), isZh ? p[1] : p[2], packCnt.get(idx) || 0]).filter((x) => x[2] > 0),
          ],
        },
        {
          type: 'select', key: 'e', label: fieldLabel('era', LANG),
          options: [
            ['', T.evAllEras || (isZh ? '全部时期' : 'All eras'), raw.rows.length],
            ...raw.eras.map((e, idx) => [String(idx), isZh ? e[1] : e[2], eraCnt.get(idx) || 0]).filter((x) => x[2] > 0),
          ],
        },
        {
          type: 'select', key: 't', label: fieldLabel('event_type', LANG),
          options: [
            ['', T.evAllTracks || (isZh ? '全部事件类型' : 'All types'), raw.rows.length],
            ...(raw.tracks || []).map((tr, idx) => [String(idx), isZh ? tr[1] : tr[2], trackCnt.get(idx) || 0]).filter((x) => x[2] > 0),
          ],
        },
      ]
      cols = [
        { label: '', thumb: true, width: '78px' },
        { label: kindLabel('event', LANG), primary: true, width: '24%' },
        { label: fieldLabel('region_pack', LANG), width: '13%' },
        { label: fieldLabel('era', LANG), width: '10%' },
        { label: fieldLabel('event_type', LANG), width: '11%' },
        { label: fieldLabel('artwork', LANG) },
      ]
      rows = raw.rows.map((r) => {
        const [pri, alt] = pickLocal(nmMap, 'event', r[0], r[1], r[2])
        const pk = raw.packs[r[3]] ? (isZh ? raw.packs[r[3]][1] : raw.packs[r[3]][2]) : ''
        const yr = r[5] || (raw.eras[r[4]] ? (isZh ? raw.eras[r[4]][1] : raw.eras[r[4]][2]) : '')
        const trk = raw.tracks?.[r[6]] ? (isZh ? raw.tracks[r[6]][1] : raw.tracks[r[6]][2]) : ''
        const artTitle = isZh ? (r[10] || r[9] || '') : (r[9] || r[10] || '')
        const artist = isZh ? (r[12] || r[11] || '') : (r[11] || r[12] || '')
        const artDisp = artist ? `${artTitle} · ${artist}` : artTitle
        const thumb = r[13] ? `${DATA}/art/${encodeURIComponent(r[13])}.webp` : ''
        const v = [thumb, pri, pk, yr, trk, artDisp]
        const hay = [pri, alt, r[1], r[2], pk, yr, trk, r[7], r[8], r[9], r[10], r[11], r[12], r[0]].filter(Boolean).join(' ').toLowerCase()
        return { href: entryPath(LANG, 'ck3', 'event', r[0]), v, f: { p: r[3], e: r[4], t: r[6] }, hay }
      })
      activeTableCtrl = mountTable(slot, {
        cols, rows, lang: LANG, onNavigate: softNav, facets,
        searchPlaceholder: T.evCk3SearchPlaceholder || (isZh ? '搜索事件名、领地、年份、画作、馆藏或画家…' : 'Search events, titles, years, artworks, museums, or artists…'),
        initialSortCol: 1, rowHeight: 38, minWidth: 920, initialState: savedTableState,
      })
      return
    } else if (g === 'eu5') {
      minWidth = 560
      cols = [
        { label: kindLabel(k, LANG), width: '38%' },
        { label: isZh ? 'English' : 'Alt', width: '36%' },
        { label: fieldLabel('id', LANG) },
      ]
      rows = raw.map((r) => {
        const [pri, alt] = pickLocal(nmMap, k, r[0], r[1], r[2])
        const v = [pri, alt, r[0]]
        return { href: entryPath(LANG, 'eu5', k, r[0]), v, hay: v.join(' ').toLowerCase() }
      })
    } else if (g === 'eu4' && k === 'province') {
      minWidth = 960
      cols = [
        { label: kindLabel('province', LANG), width: '14%' }, { label: isZh ? 'English' : '中文', width: '14%' },
        { label: 'ID', num: true, width: '7%' }, { label: fieldLabel('region', LANG), width: '21%' },
        { label: fieldLabel('owner_1444', LANG), width: '12%' }, { label: fieldLabel('culture', LANG), width: '12%' },
        { label: fieldLabel('religion', LANG), width: '11%' }, { label: fieldLabel('development', LANG), num: true },
      ]
      rows = raw.map((r) => {
        const [pri, alt] = isZh ? [r[2], r[1]] : [r[1], r[2]]
        const reg = isZh ? `${r[4]} / ${r[6]}` : `${r[3]} / ${r[5]}`
        const v = [pri, alt, Number(r[0]), reg, isZh ? r[8] : r[7], isZh ? r[10] : r[9], isZh ? r[12] : r[11], r[13]]
        return { href: entryPath(LANG, 'eu4', 'province', r[0]), v, hay: v.join(' ').toLowerCase() }
      })
    } else if (g === 'eu4' && k === 'wonder') {
      minWidth = 680
      cols = [
        { label: kindLabel('wonder', LANG), width: '27%' }, { label: isZh ? 'English' : '中文', width: '27%' },
        { label: fieldLabel('province', LANG), link: true, width: '22%' }, { label: fieldLabel('region', LANG) },
      ]
      rows = raw.map((r) => {
        const [pri, alt] = isZh ? [r[2], r[1]] : [r[1], r[2]]
        const v = [pri, alt, isZh ? r[5] : r[4], isZh ? r[7] : r[6]]
        const links = { 2: r[3] ? entryPath(LANG, 'eu4', 'province', r[3]) : null }
        return { href: entryPath(LANG, 'eu4', 'wonder', r[0]), v, links, hay: v.join(' ').toLowerCase() }
      })
    } else {
      minWidth = 640
      cols = [
        { label: kindLabel(k, LANG), width: '28%' }, { label: isZh ? 'English' : 'Alt', width: '28%' },
        { label: fieldLabel('group', LANG), width: '22%' }, { label: fieldLabel('id', LANG) },
      ]
      rows = raw.map((r) => {
        const [pri, alt] = pickLocal(nmMap, k, r[0], r[1], r[2])
        const v = [pri, alt, pick2(r[3], r[4]), r[0]]
        return { href: entryPath(LANG, g, k, r[0]), v, hay: v.join(' ').toLowerCase() }
      })
    }
    activeTableCtrl = mountTable(slot, { cols, rows, lang: LANG, onNavigate: softNav, minWidth, initialState: savedTableState })
  } catch (err) {
    console.error('table hydrate failed', err)
    if (slot.isConnected) {
      const msg = LANG === 'zh' ? '表格加载超时，点击重试' : 'Table load timed out — Retry'
      slot.innerHTML = `<div class="empty"><button type="button" class="tbl-retry">${esc(msg)}</button></div>`
      slot.querySelector('.tbl-retry')?.addEventListener('click', () => { slot.innerHTML = ''; void initTable(root) })
    }
  } finally { progDone() }
}

// ---------- 7. EU5 双层交互地图（极速启动 + 单例停靠复用 + 完整加载动效） ----------
const keyName = (k) => k.replace(/_/g, ' ').replace(/\b[a-z]/g, (c) => c.toUpperCase())
const mercatorY = (lat) => (1 - Math.asinh(Math.tan(Math.max(-85, Math.min(85, lat)) * Math.PI / 180)) / Math.PI) / 2
const wrap01 = (n) => ((n % 1) + 1) % 1

function unpackLocIndex(raw) {
  const L = raw.locs, n = L.id.length
  const locs = new Array(n), locById = Object.create(null)
  const ids = L.id, nms = L.nm, lon10 = L.lon10, lat10 = L.lat10
  const nCols = Object.fromEntries(L.n)
  let lon = 0, lat = 0
  for (let i = 0; i < n; i++) {
    lon += lon10[i]; lat += lat10[i]
    const id = ids[i]
    const nm = nms[i] === 0 ? keyName(id) : nms[i]
    locs[i] = [id, nm, nCols[3][i], lon / 10, lat / 10, nCols[6][i], nCols[7][i], nCols[8][i]]
    locById[id] = i
  }
  return { category: raw.category, locs, locById }
}

let eu5MapMeta = null
let eu5MapMetaReq = null
let eu5LocIdx = null
let eu5LocIdxReq = null
let eu5Names = null

const getEu5MapMeta = (priority = 'low') => (eu5MapMetaReq ??= fetchJson(`map-meta-${LANG === 'zh' ? 'zh' : 'en'}.json`, priority).then((m) => {
  m.cultureColors = groupColors(m.culture.map((x) => x[0]), m.culture_group || {})
  m.religionColors = groupColors(m.religion.map((x) => x[0]), m.religion_group || {})
  eu5MapMeta = m
  return m
}).catch((e) => { eu5MapMetaReq = null; throw e }))

const getEu5LocIndex = (priority = 'low') => (eu5LocIdxReq ??= fetchJson(`idx-loc-${LANG === 'zh' ? 'zh' : 'en'}.json`, priority).then((raw) => {
  eu5LocIdx = unpackLocIndex(raw)
  sharedMap?.setIndex(eu5LocIdx)
  return eu5LocIdx
}).catch((e) => { eu5LocIdxReq = null; throw e }))

const ensureEu5Names = () => loadLangNames('eu5').then((m) => { eu5Names = m; return m })

const pickShardCache = new Map()
const getLocIdByIndex = async (i) => {
  if (eu5LocIdx) return eu5LocIdx.locs[i]?.[0] || null
  const shardIdx = Math.floor(i / 256)
  if (!pickShardCache.has(shardIdx)) pickShardCache.set(shardIdx, fetchJson(`pick/${shardIdx}.json`, 'high').catch(() => []))
  const arr = await pickShardCache.get(shardIdx)
  return arr[i % 256] || null
}

// 地块卡片：边缘 /_map/pick?id= 一次返回四张卡片的 HTML，不在浏览器里拉清单和多个文本分片
const locPanelCache = new Map()
const fetchLocPanel = (id) => {
  if (!locPanelCache.has(id)) {
    locPanelCache.set(id, fetch(`/${LANG}/_map/pick?id=${encodeURIComponent(id)}`, { priority: 'high' })
      .then((r) => {
        if (r.status === 204) return { html: '' }
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return r.json()
      })
      .catch(() => { locPanelCache.delete(id); return null }))
  }
  return locPanelCache.get(id)
}

async function showLocPanel(id) {
  const insp = $('#insp')
  if (!insp) return
  const seq = pickSeq
  progStart()
  try {
    const res = await fetchLocPanel(id)
    if (seq !== pickSeq || !insp.isConnected) return
    insp.innerHTML = res ? (res.html || `<p class="hint">${esc(T.mapEmpty)}</p>`) : `<p class="hint">${esc(T.mapPickError)}</p>`
    insp.parentElement.scrollTop = 0
  } finally {
    progDone()
  }
}


let sharedMap = null
let sharedMapBox = null
let mapModPromise = null
let mapInitPromise = null
let pickSeq = 0
let geoPickAbort = null

function warmEu5Tiles() {
  const lblLang = LANG === 'zh' ? 'zh' : 'en'
  const pre = window.__eu5Pre || (window.__eu5Pre = { tiles: Object.create(null), labels: null })
  if (!pre.labels) {
    pre.labels = fetch(`${DATA}/labels.${lblLang}.json`, { priority: 'low' }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
  }
  for (const key of ['1/1/0', '1/0/0', '1/1/1', '1/0/1']) {
    if (!pre.tiles[key]) {
      pre.tiles[key] = fetch(`${DATA}/tiles-ov/${key}.pbf`, { priority: 'low' }).then((r) => (r.ok ? r.arrayBuffer() : new ArrayBuffer(0))).catch(() => null)
    }
  }
}

function warmEu5Map() {
  warmEu5Tiles()
  mapModPromise ??= import('./map.js').catch((e) => { mapModPromise = null; throw e })
  return mapModPromise
}

function positionStaticPreview(prevEl) {
  if (!prevEl || prevEl.dataset.positioned) return
  prevEl.dataset.positioned = '1'
  const z = defaultMapZoom()
  const s = 512 * 2 ** z
  const x = (DEFAULT_CENTER[0] + 180) / 360
  const y = mercatorY(DEFAULT_CENTER[1])
  prevEl.style.backgroundSize = `${s}px ${s}px`
  prevEl.style.backgroundPosition = `${prevEl.clientWidth / 2 - x * s}px ${prevEl.clientHeight / 2 - y * s}px`
}

function fadeOutPreview(prevEl) {
  if (!prevEl || !prevEl.isConnected) return
  prevEl.classList.add('fade-out')
  setTimeout(() => prevEl.remove(), 220)
}

function parkMap() {
  const curSlot = $('#slot-map')
  curSlot?.previewMap?.dispose()
  geoPickAbort?.abort()
  geoPickAbort = null
  if (sharedMapBox && $('#parking')) $('#parking').appendChild(sharedMapBox)
  const tip = $('#tip')
  if (tip) tip.hidden = true
}

async function initEu5Map() {
  const mapSlot = $('#slot-map')
  if (!mapSlot) return
  const deepLoc = location.pathname.match(LOC_PATH_RE)
  if (deepLoc) {
    ++pickSeq
    void showLocPanel(decodeURIComponent(deepLoc[1]))
  }
  const preview = mapSlot.previewMap
  const prevEl = mapSlot.querySelector('.map-preview')
  const progEl = mapSlot.querySelector('.map-prog')
  const busyEl = mapSlot.querySelector('.map-busy')
  const setProg = (on) => progEl?.classList.toggle('active', on)

  const initialView = preview?.view() || { center: DEFAULT_CENTER, zoom: defaultMapZoom() }

  if (!sharedMap) {
    if (!preview && prevEl) positionStaticPreview(prevEl)
    setProg(true)
    progStart()
    try {
      mapInitPromise ??= warmEu5Map().then(async ({ createMap }) => {
        sharedMapBox = document.createElement('div')
        sharedMapBox.id = 'mapbox'
        mapSlot.appendChild(sharedMapBox)
        sharedMap = await createMap({ el: sharedMapBox, lang: LANG, data: DATA, view: initialView })
        if (eu5LocIdx) sharedMap.setIndex(eu5LocIdx)
        return sharedMap
      })
      await mapInitPromise
    } catch (err) {
      progDone()
      setProg(false)
      console.error('EU5 map init failed', err)
      const st = prevEl?.querySelector('.ms-t')
      if (st && prevEl?.dataset.detailError) st.textContent = prevEl.dataset.detailError
      const sp = prevEl?.querySelector('.spin-inline')
      if (sp) sp.hidden = true
      return
    }
    if (!mapSlot.isConnected) { progDone(); return }
    if (preview) {
      await preview.handoff((v) => sharedMap.showView(v))
    } else {
      await sharedMap.showView(initialView)
      if (!mapSlot.isConnected) { progDone(); return }
      fadeOutPreview(prevEl)
    }
    setProg(false)
    progDone()
  } else {
    // 软导航切回已停靠的 MapLibre 实例：0ms 瞬时还原！
    prevEl?.remove()
    setProg(false)
    sharedMap.mount(mapSlot)
  }
  if (!mapSlot.isConnected) return

  const isZh = LANG === 'zh'
  const pickPair = (row) => row[1] || row[0]
  const locLabel = (l) => eu5Names?.location?.[l[0]] || l[1]
  const tip = $('#tip')

  sharedMap.onLoadingChange = (busy) => {
    setProg(busy)
    if (busyEl) busyEl.hidden = !busy
  }
  sharedMap.onNeedIndex = () => { void getEu5LocIndex('low') }

  sharedMap.onHoverRegion = (layer, val, x, y) => {
    if (!tip) return
    if (!eu5MapMeta) { void getEu5MapMeta('high'); return }
    let label = ''
    if (val != null && val >= 0) {
      if (layer === 'culture' && eu5MapMeta.culture[val]) label = pickPair(eu5MapMeta.culture[val])
      else if (layer === 'religion' && eu5MapMeta.religion[val]) label = pickPair(eu5MapMeta.religion[val])
      else if (eu5MapMeta.owner[val]) label = pickPair(eu5MapMeta.owner[val])
    }
    if (!label) { tip.hidden = true; return }
    tip.innerHTML = `<b>${esc(label)}</b>`
    tip.hidden = false
    tip.style.left = `${Math.min(x + 14, innerWidth - 220)}px`
    tip.style.top = `${Math.min(y + 14, innerHeight - 60)}px`
  }

  sharedMap.onHoverCell = (i, x, y) => {
    if (!tip) return
    if (!eu5LocIdx) { void getEu5LocIndex('high'); void getEu5MapMeta('high'); return }
    const l = eu5LocIdx.locs[i]
    if (!l) { tip.hidden = true; return }
    const ow = (l[5] >= 0 && eu5MapMeta?.owner[l[5]]) ? pickPair(eu5MapMeta.owner[l[5]]) : ''
    tip.innerHTML = `<b>${esc(locLabel(l))}</b>${ow ? ` <span>${esc(ow)}</span>` : ''}`
    tip.hidden = false
    tip.style.left = `${Math.min(x + 14, innerWidth - 220)}px`
    tip.style.top = `${Math.min(y + 14, innerHeight - 60)}px`
  }
  sharedMap.onLeave = () => { if (tip) tip.hidden = true }

  async function selectLoc(i) {
    const insp = $('#insp')
    if (!insp) return
    const seq = ++pickSeq
    geoPickAbort?.abort()
    sharedMap.select(i)

    const id = await getLocIdByIndex(i)
    if (!id || seq !== pickSeq || !insp.isConnected) return
    const l = eu5LocIdx?.locs[i]
    const headName = l ? locLabel(l) : keyName(id)
    insp.innerHTML = `<div class="rel"><div class="rk">${esc(kindLabel('location', LANG))}</div>`
      + `<h2><a href="${entryPath(LANG, 'eu5', 'location', id)}">${esc(headName)}</a></h2>`
      + `<div class="skel-card"><div class="skel-row"></div><div class="skel-row"></div><div class="skel-row short"></div></div></div>`
    const path = `/${LANG}/eu5/map/${encodeURIComponent(id)}`
    pushMapPath(path)
    await showLocPanel(id)
  }

  // 低缩放融合层点选：通过边缘 /_map/pick 单 RTT 返回完整四卡片 + 精确地块编号
  async function pickGeo(lngLat) {
    const insp = $('#insp')
    if (!insp) return
    const seq = ++pickSeq
    geoPickAbort?.abort()
    const ctrl = new AbortController()
    geoPickAbort = ctrl
    sharedMap.setPin(lngLat)
    const u = wrap01((lngLat.lng + 180) / 360)
    const v = mercatorY(lngLat.lat)
    if (v < 0 || v >= 1) return
    insp.innerHTML = `<div class="rel"><div class="rk">${esc(kindLabel('location', LANG))}</div>`
      + `<div class="skel-card"><div class="skel-bar"></div><div class="skel-row"></div><div class="skel-row"></div><div class="skel-row short"></div></div></div>`
    progStart()
    try {
      const url = `/${LANG}/_map/pick?x=${Math.floor(u * PICK_COORD_SCALE)}&y=${Math.floor(v * PICK_COORD_SCALE)}`
      const res = await fetch(url, { signal: ctrl.signal, priority: 'high' })
      if (seq !== pickSeq || !insp.isConnected) return
      if (res.status === 204) {
        insp.innerHTML = `<p class="hint">${esc(T.mapEmpty)}</p>`
        return
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const { id, idx, html } = await res.json()
      if (seq !== pickSeq || !insp.isConnected) return
      if (Number.isInteger(idx)) sharedMap.select(idx)
      insp.innerHTML = html
      insp.parentElement.scrollTop = 0
      const path = `/${LANG}/eu5/map/${encodeURIComponent(id)}`
      pushMapPath(path)
    } catch {
      if (!ctrl.signal.aborted && seq === pickSeq && insp.isConnected) {
        insp.innerHTML = `<p class="hint">${esc(T.mapPickError)}</p>`
      }
    } finally {
      if (geoPickAbort === ctrl) geoPickAbort = null
      progDone()
    }
  }

  sharedMap.onPickCell = (i) => { void selectLoc(i) }
  sharedMap.onPickGeo = (ll) => { void pickGeo(ll) }

  const layerbar = $('#layerbar')
  if (layerbar) {
    const LAYERS = ['country', 'location', 'culture', 'religion']
    let activeLayer = sharedMap.layer || 'country'
    const setLayer = async (name) => {
      if (activeLayer === name && name !== 'location') return
      activeLayer = name
      const btn = layerbar.querySelector(`button[data-layer="${name}"]`)
      layerbar.querySelectorAll('button').forEach((b) => {
        b.classList.toggle('on', b.dataset.layer === name)
        b.classList.remove('busy')
      })
      if (name === 'country') {
        await sharedMap.setColors('country', null, { countryLabels: true })
        return
      }
      btn?.classList.add('busy')
      progStart()
      setProg(true)
      try {
        if (name === 'location') {
          if (sharedMap.getZoom() < 3.1) sharedMap.easeTo({ zoom: 3.3, duration: 420 })
          const idx = await getEu5LocIndex('high')
          if (activeLayer !== name) return
          await sharedMap.setColors('location', idx.locs.map((l) => (l[2] === 0 ? hsl(hash(l[0]) % 360, 42, 74) : '')), { countryLabels: false })
        } else if (name === 'culture') {
          const meta = await getEu5MapMeta('high')
          if (activeLayer !== name) return
          await sharedMap.setColors('culture', { prop: 'c', colors: meta.cultureColors }, { countryLabels: false })
        } else if (name === 'religion') {
          const meta = await getEu5MapMeta('high')
          if (activeLayer !== name) return
          await sharedMap.setColors('religion', { prop: 'r', colors: meta.religionColors }, { countryLabels: false })
        }
      } finally {
        btn?.classList.remove('busy')
        setProg(false)
        progDone()
      }
    }
    layerbar.innerHTML = `<div class="lg">${LAYERS.map((k) => `<button type="button" data-layer="${k}" class="${k === activeLayer ? 'on' : ''}">${esc(kindLabel(k, LANG))}</button>`).join('')}</div>`
    layerbar.onclick = (e) => {
      const b = e.target.closest('button[data-layer]')
      if (b) void setLayer(b.dataset.layer)
    }
  }

  // 若 URL 带 /eu5/map/{kind}/{id} 或 /eu5/map/{id}，按需拉取索引聚焦；否则仅静默预热 32 KB map-meta
  const mMatch = location.pathname.match(/^\/[a-z]{2}\/eu5\/map\/([^/]+)(?:\/([^/]+))?$/)
  if (mMatch) {
    progStart()
    try {
      if (deepLoc) {
        // 卡片接口已带回序号和坐标，不等 383 KB 地块索引
        const res = await fetchLocPanel(decodeURIComponent(deepLoc[1]))
        if (!mapSlot.isConnected || !res?.ll) return
        sharedMap.focusLngLat(res.ll, 5)
        sharedMap.select(res.idx)
        return
      }
      const [meta] = await Promise.all([getEu5MapMeta('high'), getEu5LocIndex('high'), ensureEu5Names()])
      if (!mapSlot.isConnected) return
      const a = decodeURIComponent(mMatch[1]), b = mMatch[2] ? decodeURIComponent(mMatch[2]) : null
      if (b) {
        if (a === 'country') { const oi = meta.owner.findIndex((x) => x[0] === b); if (oi >= 0) sharedMap.highlight('o', [oi]) }
        else if (a === 'culture') { const ci = meta.culture.findIndex((x) => x[0] === b); if (ci >= 0) { await sharedMap.setColors('culture', { prop: 'c', colors: meta.cultureColors }, { countryLabels: false }); sharedMap.highlight('c', [ci]) } }
        else if (a === 'religion') { const ri = meta.religion.findIndex((x) => x[0] === b); if (ri >= 0) { await sharedMap.setColors('religion', { prop: 'r', colors: meta.religionColors }, { countryLabels: false }); sharedMap.highlight('r', [ri]) } }
      }
    } finally { progDone() }
  } else {
    // 仅在空闲后静默预热 32 KB 的 map-meta.json（不再自动偷跑 483 KB 大地块索引！）
    const idleWarm = () => { void getEu5MapMeta('low').catch(() => {}); void ensureEu5Names().catch(() => {}) }
    if ('requestIdleCallback' in window) requestIdleCallback(idleWarm, { timeout: 2500 })
    else setTimeout(idleWarm, 1200)
  }
}

// ---------- 8. 客户端软导航 (?frag=1) + 64 页 LRU 缓存 + 65ms 悬停预取 ----------
const pageCache = new Map()
const inflightFrag = new Map()
const MAX_CACHE = 64

function cachePut(path, data) {
  if (pageCache.has(path)) pageCache.delete(path)
  pageCache.set(path, data)
  if (pageCache.size > MAX_CACHE) pageCache.delete(pageCache.keys().next().value)
}

function isSoftLink(a) {
  if (!a || a.target || a.hasAttribute('download')) return false
  const href = a.getAttribute('href')
  if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('http')) return false
  if (href.endsWith('.md')) return false
  return href.startsWith(`/${LANG}/`)
}

function fetchFrag(path, priority = 'auto') {
  if (pageCache.has(path)) return Promise.resolve(pageCache.get(path))
  if (inflightFrag.has(path)) return inflightFrag.get(path)
  const sep = path.includes('?') ? '&' : '?'
  const req = fetchWithRetry(`${path}${sep}frag=1`, { priority, timeoutMs: 10000, retries: 1 })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => { if (d) cachePut(path, d); return d })
    .catch(() => null)
    .finally(() => inflightFrag.delete(path))
  inflightFrag.set(path, req)
  return req
}

function updateHeader(game, activeSection) {
  document.documentElement.dataset.game = game || ''
  document.querySelectorAll('#games a[data-game-tab]').forEach((a) => {
    a.classList.toggle('on', !!game && a.dataset.gameTab === game)
  })
  const curGame = game || 'eu5'
  const navList = $('#nav-list')
  if (navList) {
    navList.href = listPath(LANG, curGame, GAMES[curGame].defaultKind)
    navList.classList.toggle('on', activeSection === 'list')
  }
  const navRand = $('#nav-rand')
  if (navRand) navRand.dataset.random = game || 'all'
  const navCl = $('#nav-cl')
  if (navCl) navCl.classList.toggle('on', activeSection === 'changelog')
  const navComm = $('#nav-comm')
  if (navComm) navComm.classList.toggle('on', activeSection === 'community')
}

let navSeq = 0
let closeEditorFn = null
let currentPath = location.pathname
let currentHash = location.hash
let navKeySeq = typeof history.state?.navKey === 'number' && history.state.navKey > 0 ? history.state.navKey : 1
let currentNavKey = navKeySeq
const viewStates = createViewStateStore(MAX_CACHE)

if (!history.state || typeof history.state.navKey !== 'number') {
  try { history.replaceState({ ...(history.state || {}), navKey: currentNavKey }, '', location.href) } catch { /* ignore */ }
}

function saveCurrentViewState() {
  viewStates.set(currentNavKey, {
    scrollY: window.scrollY || 0,
    tableState: activeTableCtrl?.getState?.() || null,
  })
}

function pushMapPath(path) {
  if (location.pathname === path && currentPath === path) return
  saveCurrentViewState()
  const nextKey = ++navKeySeq
  history.pushState({ navKey: nextKey }, '', path)
  currentPath = path
  currentHash = ''
  currentNavKey = nextKey
}

function applyHashState(hashStr, { fromPopstate = false, restoreScrollY = null } = {}) {
  if (hashStr === '#edit' && $('#entry-edit-data')) {
    void openEditFromPage('')
    return
  }
  if (hashStr === '#edit-agent' && $('#entry-edit-data')) {
    void openEditFromPage('agent')
    return
  }
  if (fromPopstate) closeEditorFn?.()
  if (hashStr) {
    const el = document.getElementById(hashStr.slice(1))
    if (el) el.scrollIntoView()
  } else if (fromPopstate && typeof restoreScrollY === 'number') {
    scrollTo(0, restoreScrollY)
  }
}

async function softNav(url, { push = true } = {}) {
  const parsed = new URL(url, location.origin)
  const path = parsed.pathname
  const hashStr = parsed.hash
  if (qBox) qBox.hidden = true

  const action = classifyNavigation({
    currentPath,
    targetPath: path,
    hasLiveMap: Boolean($('#slot-map') && sharedMap),
  })

  if (action === 'same-path') {
    if (push) {
      if (hashStr !== currentHash) {
        saveCurrentViewState()
        const nextKey = ++navKeySeq
        history.pushState({ navKey: nextKey }, '', path + hashStr)
        currentNavKey = nextKey
        currentHash = hashStr
      }
      applyHashState(hashStr)
    } else {
      currentHash = hashStr
      let savedY = null
      if (typeof history.state?.navKey === 'number') {
        currentNavKey = history.state.navKey
        savedY = viewStates.get(currentNavKey)?.scrollY ?? null
      }
      applyHashState(hashStr, { fromPopstate: true, restoreScrollY: savedY })
    }
    return
  }

  saveCurrentViewState()
  closeEditorFn?.()

  // EU5 地图内点选地块之间的前进/后退：复用当前地图实例直接切换地块卡片与焦点，无需整页重绘
  if (action === 'map-loc') {
    const locMatch = path.match(LOC_PATH_RE)
    if (locMatch) {
      ++navSeq
      currentPath = path
      currentHash = hashStr
      if (push) {
        const nextKey = ++navKeySeq
        history.pushState({ navKey: nextKey }, '', path + hashStr)
        currentNavKey = nextKey
      } else if (typeof history.state?.navKey === 'number') {
        currentNavKey = history.state.navKey
      }
      const locId = decodeURIComponent(locMatch[1])
      const seq = ++pickSeq
      void showLocPanel(locId)
      void fetchLocPanel(locId).then((res) => {
        if (seq !== pickSeq || !$('#slot-map') || !sharedMap || !res?.ll) return
        sharedMap.focusLngLat(res.ll, 5)
        if (Number.isInteger(res.idx)) sharedMap.select(res.idx)
      })
      return
    }
  }

  const seq = ++navSeq
  const mainEl = $('#page')
  if (!mainEl) {
    if (push) location.href = url
    else location.reload()
    return
  }

  const cached = pageCache.has(path)
  if (!cached) {
    progStart()
    mainEl.classList.add('loading-fade')
  }
  const data = await fetchFrag(path, 'high')
  if (!cached) progDone()
  if (seq !== navSeq) return
  if (!data) {
    mainEl.classList.remove('loading-fade')
    if (push) location.href = url
    else location.reload()
    return
  }

  parkMap()
  activeTableCtrl = null
  mainEl.innerHTML = data.html
  mainEl.classList.remove('loading-fade')
  document.title = data.title
  updateHeader(data.game, data.activeSection)
  currentPath = path
  currentHash = hashStr

  let restoreState = null
  if (push) {
    const nextKey = ++navKeySeq
    history.pushState({ navKey: nextKey }, '', path + hashStr)
    currentNavKey = nextKey
  } else {
    const targetKey = typeof history.state?.navKey === 'number' ? history.state.navKey : null
    if (targetKey != null) {
      currentNavKey = targetKey
      restoreState = viewStates.get(targetKey)
    } else {
      currentNavKey = ++navKeySeq
      try { history.replaceState({ ...(history.state || {}), navKey: currentNavKey }, '', location.href) } catch { /* ignore */ }
    }
  }

  if (hashStr) {
    const target = document.getElementById(hashStr.slice(1))
    if (target) target.scrollIntoView()
    else scrollTo(0, 0)
  } else if (!push && restoreState) {
    scrollTo(0, restoreState.scrollY || 0)
  } else {
    scrollTo(0, 0)
  }
  void initCurrentPage(restoreState)
}

document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  const a = e.target.closest('a[href]')
  if (!isSoftLink(a)) return
  e.preventDefault()
  void softNav(a.getAttribute('href'))
})

// 悬停 / 触摸预取（65ms 防抖；悬停 EU5 顺手预热地图模块与列表分片）
let hoverTimer = null
function schedulePrefetch(e) {
  const a = e.target.closest?.('a[href]')
  if (!isSoftLink(a)) return
  const path = new URL(a.getAttribute('href'), location.origin).pathname
  if (path === location.pathname) return
  clearTimeout(hoverTimer)
  hoverTimer = setTimeout(() => {
    if (!pageCache.has(path)) void fetchFrag(path, 'low')
    const m = path.match(/^\/[a-z]{2}\/(eu5|eu4|ck3|v3)\/list\/([a-z_]+)$/)
    if (m) void loadTableShard(m[1], m[2])
    const fm = path.match(/^\/[a-z]{2}\/(ck3|eu5)\/fixes$/)
    if (fm) void import('./fixes.js').then((mod) => mod.prefetchFixes(fm[1])).catch(() => {})
    if (path === `/${LANG}/eu5/` || path.startsWith(`/${LANG}/eu5/map/`)) {
      void warmEu5Map().catch(() => {})
    }
  }, 65)
}
document.addEventListener('pointerover', schedulePrefetch, { passive: true })
document.addEventListener('touchstart', schedulePrefetch, { passive: true })

window.addEventListener('popstate', () => {
  if (location.pathname.startsWith(`/${LANG}/`)) void softNav(location.pathname + location.hash, { push: false })
  else location.reload()
})

const initPageEl = $('#page')
if (initPageEl && location.pathname.startsWith(`/${LANG}/`) && !$('#slot-map', initPageEl)) {
  let initHtml = initPageEl.innerHTML
  if ($('article.hub[data-list-game]', initPageEl)) {
    const clone = initPageEl.cloneNode(true)
    const cloneSlot = $('#table-slot', clone)
    if (cloneSlot) cloneSlot.innerHTML = skeletonHtml()
    initHtml = clone.innerHTML
  } else if ($('article.fixes-page[data-fixes-game]', initPageEl)) {
    const clone = initPageEl.cloneNode(true)
    const cloneSlot = $('#fixes-explorer', clone)
    if (cloneSlot) cloneSlot.innerHTML = skeletonHtml()
    initHtml = clone.innerHTML
  }
  cachePut(location.pathname, {
    title: document.title,
    game: document.documentElement.dataset.game || '',
    activeSection: $('#nav-list')?.classList.contains('on') ? 'list' : $('#nav-cl')?.classList.contains('on') ? 'changelog' : $('#nav-comm')?.classList.contains('on') ? 'community' : '',
    html: initHtml,
  })
}

async function openEditFromPage(mode = '') {
  const isPick = mode === 'pick' || mode === 'pick-agent'
  const initialTab = mode === 'agent' || mode === 'pick-agent' ? 'agent' : 'write'
  const rawEl = isPick ? $('#pick-edit-data') : $('#entry-edit-data')
  if (!rawEl) return
  let entry
  try { entry = JSON.parse(rawEl.textContent) } catch { return }
  if (!entry.text) {
    const sel = isPick ? '#insp .rel[data-kind="location"] .text p' : '.article .text p'
    entry.text = [...document.querySelectorAll(sel)]
      .map((el) => el.textContent.trim())
      .filter(Boolean)
      .join('\n\n')
  }
  const [{ openEntryEditor, closeEntryEditor }] = await Promise.all([
    import('./editor.js'),
    import('./editor.css'),
  ])
  closeEditorFn = closeEntryEditor
  await openEntryEditor(entry, { initialTab })
}

document.addEventListener('click', (e) => {
  const copyBtn = e.target.closest?.('[data-copy-link]')
  if (copyBtn) {
    e.preventDefault()
    const cleanUrl = `${location.origin}${location.pathname}`
    const done = () => {
      copyBtn.classList.add('copied')
      copyBtn.dataset.tip = T.editLinkCopied || 'Copied'
      setTimeout(() => {
        copyBtn.classList.remove('copied')
        delete copyBtn.dataset.tip
      }, 1800)
    }
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(cleanUrl).then(done).catch(() => {})
    } else {
      const tmp = document.createElement('input')
      tmp.value = cleanUrl
      document.body.appendChild(tmp)
      tmp.select()
      try { document.execCommand('copy'); done() } catch { /* ignore */ }
      tmp.remove()
    }
    return
  }

  const cwPill = e.target.closest?.('[data-cw-filter]')
  if (cwPill) {
    const wall = cwPill.closest('[data-cw-wall]')
    if (wall) applyCommunityFilter(wall, cwPill.dataset.cwFilter || 'all')
    return
  }

  const btn = e.target.closest?.('[data-open-edit]')
  if (!btn) return
  e.preventDefault()
  void openEditFromPage(btn.dataset.openEdit || '')
})

function applyCommunityFilter(wall, game) {
  const target = game || 'all'
  wall.querySelectorAll('[data-cw-filter]').forEach((b) => {
    const active = (b.dataset.cwFilter || 'all') === target
    b.classList.toggle('on', active)
    b.setAttribute('aria-pressed', active ? 'true' : 'false')
  })
  let shown = 0
  wall.querySelectorAll('.cw-card').forEach((card) => {
    const games = (card.dataset.games || '').split(/\s+/).filter(Boolean)
    const match = target === 'all' || games.includes(target)
    card.hidden = !match
    if (match) shown++
  })
  const empty = wall.querySelector('.cw-empty')
  if (empty) empty.hidden = shown > 0
}

function initCurrentPage(restoreState = null) {
  const cwWall = $('[data-cw-wall]')
  if (cwWall && cwWall.dataset.cwInit && cwWall.dataset.cwInit !== 'all') {
    applyCommunityFilter(cwWall, cwWall.dataset.cwInit)
  }
  if ($('#slot-map')) void initEu5Map()
  if ($('article.hub[data-list-game]')) void initTable(document, restoreState?.tableState || null)
  const fixEl = $('article.fixes-page[data-fixes-game]')
  if (fixEl) {
    const slot = $('#fixes-explorer', fixEl)
    if (slot) void import('./fixes.js').then((mod) => mod.mountFixesExplorer(slot, fixEl.dataset.fixesGame, { lang: LANG }))
  }
  if ($('#entry-edit-data')) {
    if (location.hash === '#edit') void openEditFromPage('')
    else if (location.hash === '#edit-agent') void openEditFromPage('agent')
  }
}

initCurrentPage()
