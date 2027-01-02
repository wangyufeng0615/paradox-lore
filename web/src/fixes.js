// 历史人物关系修正可视化对比交互模块（按需懒加载，仅 /{lang}/{ck3|eu5}/fixes 使用）
import {
  esc, entryPath, fixUi, fixCatLabel, fixRegLabel, fixRelLabel, fixFieldLabel, ui,
} from './shared.js'

const DATA = document.documentElement.dataset.data || '/data'
const LANG = document.documentElement.dataset.lang || 'en'
const cache = new Map()
const namesCache = new Map()
const PAGE_SIZE = 80

const HOSTILE_RELS = new Set(['rival', 'nemesis'])
const WARM_RELS = new Set(['friend', 'best_friend', 'lover', 'soulmate', 'guardian'])

export function prefetchFixes(game) {
  if (game !== 'ck3' && game !== 'eu5') return Promise.resolve(null)
  if (!cache.has(game)) {
    const p = fetch(`${DATA}/fixes/${game}.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .catch((err) => { cache.delete(game); throw err })
    cache.set(game, p)
  }
  return cache.get(game)
}

function loadLocalizedNames(game, lang) {
  if (lang === 'zh' || lang === 'en') return Promise.resolve(null)
  const key = `${game}:${lang}`
  if (!namesCache.has(key)) {
    namesCache.set(
      key,
      fetch(`${DATA}/names/${game}/${lang}.json`)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    )
  }
  return namesCache.get(key)
}

function pickPair(en, zh, lang) {
  return lang === 'zh' ? (zh || en || '') : (en || zh || '')
}

function pickLoc(obj, lang) {
  if (obj == null) return ''
  if (typeof obj === 'string') return obj
  return obj[lang] || (lang === 'zh' ? obj.zh : obj.en) || obj.en || obj.zh || ''
}

function charInfo(data, nmMap, game, id, lang) {
  if (!id) return { name: '', href: null, bio: false, years: '' }
  const row = data.chars?.[id]
  const locName = (lang !== 'zh' && lang !== 'en') ? nmMap?.character?.[id] : null
  const name = locName || (row ? pickPair(row[0], row[1], lang) : String(id))
  const bio = Boolean(row?.[2])
  const href = bio ? entryPath(lang, game, 'character', id) : null
  return { name, href, bio, years: row?.[3] || '' }
}

function dynInfo(data, nmMap, game, key, lang) {
  if (!key) return { name: '', href: null, bio: false }
  const row = data.dyns?.[key]
  const rawId = key.includes(':') ? key.split(':', 2)[1] : key
  const kind = row?.[3] || (key.startsWith('house:') ? 'house' : 'dynasty')
  const locName = (lang !== 'zh' && lang !== 'en') ? nmMap?.[kind]?.[rawId] : null
  const name = locName || (row ? pickPair(row[0], row[1], lang) : rawId)
  const bio = Boolean(row?.[2])
  const href = bio ? entryPath(lang, game, kind, rawId) : null
  return { name, href, bio }
}

function countryInfo(data, nmMap, game, tag, lang) {
  if (!tag) return { name: '', href: null, bio: false }
  const row = data.countries?.[tag]
  const locName = (lang !== 'zh' && lang !== 'en') ? nmMap?.country?.[tag] : null
  const name = locName || (row ? pickPair(row[0], row[1], lang) : String(tag))
  const bio = Boolean(row?.[2])
  const href = bio ? entryPath(lang, game, 'country', tag) : null
  return { name, href, bio }
}

function renderLink(info) {
  if (!info?.name) return ''
  return info.href
    ? `<a class="wl" href="${esc(info.href)}">${esc(info.name)}</a>`
    : esc(info.name)
}

function renderCharRef(val, data, nmMap, game, lang, ft) {
  if (val == null || val === '') return esc(ft.missing)
  if (typeof val === 'object') {
    if (val.broken) return `${esc(ft.brokenRef)} <span class="fix-row-id">(#${esc(val.broken)})</span>`
    if (val.raw) return esc(typeof val.raw === 'object' ? pickLoc(val.raw, lang) : String(val.raw))
  }
  return renderLink(charInfo(data, nmMap, game, String(val), lang))
}

function renderDynRef(val, data, nmMap, game, lang, ft) {
  if (val == null || val === '') return esc(ft.missing)
  return renderLink(dynInfo(data, nmMap, game, String(val), lang))
}

function genderText(g, ft) {
  const s = String(g || '').toLowerCase()
  if (s === 'm' || s === 'male') return `♂ ${ft.male}`
  if (s === 'f' || s === 'female') return `♀ ${ft.female}`
  return s || ft.missing
}

function renderOpHtml(op, data, nmMap, game, lang, ft) {
  const k = op.k || ''
  if (k === 'rel') {
    const relType = op.rel || 'friend'
    const cls = HOSTILE_RELS.has(relType) ? 'hostile' : (WARM_RELS.has(relType) ? 'warm' : '')
    const otherHtml = renderCharRef(op.other, data, nmMap, game, lang, ft)
    const bm = Array.isArray(op.bm) && op.bm.length ? ` · ${op.bm.join('/')}` : ''
    return `<span class="fix-op"><span class="fix-chip rel ${cls}">${esc(fixRelLabel(relType, lang))}${esc(bm)}</span><span class="fix-op-arr">↔</span><span class="fix-chip after">${otherHtml}</span></span>`
  }

  const label = fixFieldLabel(k, lang)
  let beforeHtml = ''
  let afterHtml = ''

  if (k === 'father' || k === 'mother') {
    beforeHtml = op.b == null ? esc(ft.missing) : renderCharRef(op.b, data, nmMap, game, lang, ft)
    afterHtml = op.a == null ? esc(ft.cleared) : renderCharRef(op.a, data, nmMap, game, lang, ft)
  } else if (k === 'spouse_add' || k === 'concubine_add') {
    const who = renderCharRef(op.c, data, nmMap, game, lang, ft)
    beforeHtml = esc(ft.missing)
    afterHtml = op.d ? `${who} (${esc(op.d)})` : who
  } else if (k === 'spouse_rm' || k === 'concubine_rm') {
    const who = renderCharRef(op.c, data, nmMap, game, lang, ft)
    beforeHtml = op.d ? `${who} (${esc(op.d)})` : who
    afterHtml = esc(ft.removed)
  } else if (k === 'spouse_date') {
    const who = renderCharRef(op.c, data, nmMap, game, lang, ft)
    beforeHtml = `${who}: ${esc(op.b || ft.missing)}`
    afterHtml = `${who}: ${esc(op.a || ft.cleared)}`
  } else if (k === 'gender') {
    beforeHtml = esc(genderText(op.b, ft))
    afterHtml = esc(genderText(op.a, ft))
  } else if (k === 'birth' || k === 'death') {
    beforeHtml = esc(op.b || ft.missing)
    afterHtml = esc(op.a || ft.cleared)
  } else if (k === 'dynasty' || k === 'house') {
    beforeHtml = op.b == null ? esc(ft.missing) : renderDynRef(op.b, data, nmMap, game, lang, ft)
    afterHtml = op.a == null ? esc(ft.cleared) : renderDynRef(op.a, data, nmMap, game, lang, ft)
  } else if (k === 'merge') {
    beforeHtml = esc(ft.dupCopies)
    afterHtml = `${esc(ft.mergedInto)} ${renderCharRef(op.into, data, nmMap, game, lang, ft)}`
  } else if (k === 'remove_phantom') {
    beforeHtml = esc(ft.vanilla)
    afterHtml = esc(ft.removed)
  } else if (k === 'add_char') {
    beforeHtml = esc(ft.missing)
    const bits = []
    if (op.f) bits.push(`${esc(fixFieldLabel('father', lang))}: ${renderCharRef(op.f, data, nmMap, game, lang, ft)}`)
    if (op.m) bits.push(`${esc(fixFieldLabel('mother', lang))}: ${renderCharRef(op.m, data, nmMap, game, lang, ft)}`)
    if (op.d) bits.push(`${esc(fixFieldLabel('dynasty', lang))}: ${renderDynRef(op.d, data, nmMap, game, lang, ft)}`)
    if (Array.isArray(op.sp) && op.sp.length) {
      bits.push(`${esc(fixFieldLabel('spouse_add', lang))}: ${op.sp.map((sid) => renderCharRef(sid, data, nmMap, game, lang, ft)).join(', ')}`)
    }
    afterHtml = bits.length ? `${esc(ft.added)} (${bits.join(' · ')})` : esc(ft.added)
  } else if (k === 'add_dyn') {
    beforeHtml = esc(ft.missing)
    afterHtml = `${esc(ft.added)}: ${renderDynRef(op.d, data, nmMap, game, lang, ft)}`
  } else if (k === 'country' || k === 'event' || k === 'reform') {
    beforeHtml = esc(pickLoc(op.b_txt, lang) || ft.vanilla)
    afterHtml = esc(pickLoc(op.a_txt, lang) || ft.fixed)
  } else if (k === 'trait_add') {
    beforeHtml = esc(ft.missing)
    afterHtml = esc(op.v || '')
  } else if (k === 'trait_rm') {
    beforeHtml = esc(op.v || '')
    afterHtml = esc(ft.removed)
  } else {
    beforeHtml = esc(op.b == null ? ft.missing : String(op.b))
    afterHtml = esc(op.a == null ? ft.cleared : String(op.a))
  }

  return `<span class="fix-op"><span class="fix-op-k">${esc(label)}</span><span class="fix-chip before">${beforeHtml}</span><span class="fix-op-arr">→</span><span class="fix-chip after">${afterHtml}</span></span>`
}

function itemTitleHtml(it, data, nmMap, game, lang) {
  const tk = it.tk || 'c'
  if (tk === 'c') {
    const info = charInfo(data, nmMap, game, it.t, lang)
    const yrs = info.years ? ` <span class="fix-years">${esc(info.years)}</span>` : ''
    return renderLink(info) + yrs
  }
  if (tk === 'd') return renderLink(dynInfo(data, nmMap, game, it.t, lang))
  if (tk === 'g') return renderLink(countryInfo(data, nmMap, game, it.t, lang))
  if (tk === 'e' || tk === 'r') {
    const evOp = (it.ops || []).find((o) => o.title)
    if (evOp?.title) return esc(pickLoc(evOp.title, lang))
  }
  return esc(it.t || it.id)
}

function buildSearchHay(it, data, nmMap, lang) {
  const parts = [it.id, it.t, it.reg, it.cat, fixCatLabel(it.cat, lang), fixRegLabel(it.reg, lang), it.note]
  const addC = (id) => {
    if (!id || typeof id !== 'string') return
    parts.push(id)
    const r = data.chars?.[id]
    if (r) parts.push(r[0], r[1])
    if (nmMap?.character?.[id]) parts.push(nmMap.character[id])
  }
  const addD = (key) => {
    if (!key || typeof key !== 'string') return
    parts.push(key)
    const r = data.dyns?.[key]
    if (r) parts.push(r[0], r[1])
  }
  const addG = (tag) => {
    if (!tag) return
    parts.push(tag)
    const r = data.countries?.[tag]
    if (r) parts.push(r[0], r[1])
  }
  if (it.tk === 'c') addC(it.t)
  else if (it.tk === 'd') addD(it.t)
  else if (it.tk === 'g') addG(it.t)
  for (const op of it.ops || []) {
    if (op.k === 'father' || op.k === 'mother') { addC(op.b); addC(op.a) }
    else if (op.k === 'dynasty' || op.k === 'house') { addD(op.b); addD(op.a) }
    else if (op.k === 'merge') addC(op.into)
    else if (op.k === 'rel') { addC(op.other); parts.push(op.rel, fixRelLabel(op.rel, lang)) }
    else if (op.k === 'add_char') { addC(op.f); addC(op.m); addD(op.d); for (const s of op.sp || []) addC(s) }
    else if (op.k === 'add_dyn') addD(op.d)
    else if (op.c && typeof op.c === 'string') addC(op.c)
    if (op.title) parts.push(op.title.en, op.title.zh)
    if (op.b_txt) parts.push(op.b_txt.en, op.b_txt.zh)
    if (op.a_txt) parts.push(op.a_txt.en, op.a_txt.zh)
  }
  return parts.filter(Boolean).join(' ').toLowerCase()
}

export async function mountFixesExplorer(slot, game, { lang = LANG } = {}) {
  const ft = fixUi(lang)
  const t = ui(lang)
  let data, nmMap
  try {
    ;[data, nmMap] = await Promise.all([prefetchFixes(game), loadLocalizedNames(game, lang)])
  } catch (err) {
    console.error('fixes load failed', err)
    if (slot.isConnected) {
      slot.innerHTML = `<div class="fix-empty"><button type="button" class="btn fix-retry">${esc(ft.loadError)}</button></div>`
      slot.querySelector('.fix-retry')?.addEventListener('click', () => { void mountFixesExplorer(slot, game, { lang }) })
    }
    return null
  }
  if (!slot.isConnected || !data) return null

  const items = (data.items || []).map((it) => ({
    ...it,
    _hay: buildSearchHay(it, data, nmMap, lang),
  }))

  const sp = new URLSearchParams(location.search)
  let curCat = sp.get('cat') || ''
  let curReg = sp.get('reg') || ''
  let curBm = sp.get('bm') || ''
  let onlyBio = sp.get('bio') === '1'
  let onlyAlive = game === 'ck3' && sp.get('alive') === '1'
  let query = sp.get('q') || ''

  const catCounts = new Map()
  const regCounts = new Map()
  const bmCounts = new Map()
  for (const it of items) {
    catCounts.set(it.cat, (catCounts.get(it.cat) || 0) + 1)
    if (it.reg) regCounts.set(it.reg, (regCounts.get(it.reg) || 0) + 1)
    for (const bm of it.bm || []) {
      const k = String(bm)
      if (game === 'ck3' || k !== '1337') bmCounts.set(k, (bmCounts.get(k) || 0) + 1)
    }
  }
  const catEntries = [...catCounts.entries()].sort((a, b) => b[1] - a[1])
  const regEntries = [...regCounts.entries()].sort((a, b) => b[1] - a[1])
  const bmOrder = ['867', '1066', '1178']
  const bmEntries = [...bmCounts.entries()].sort((a, b) => {
    const ia = bmOrder.indexOf(a[0])
    const ib = bmOrder.indexOf(b[0])
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib)
    return a[0].localeCompare(b[0])
  })

  if (curCat && !catCounts.has(curCat)) curCat = ''
  if (curReg && !regCounts.has(curReg)) curReg = ''
  if (curBm && !bmCounts.has(curBm)) curBm = ''

  const catPillsHtml = [
    `<button type="button" class="fpill${curCat === '' ? ' on' : ''}" data-cat="">${esc(ft.allCats)} <span>${items.length.toLocaleString()}</span></button>`,
    ...catEntries.map(([ck, cnt]) =>
      `<button type="button" class="fpill${curCat === ck ? ' on' : ''}" data-cat="${esc(ck)}">${esc(fixCatLabel(ck, lang))} <span>${cnt.toLocaleString()}</span></button>`
    ),
  ].join('')

  const regOptsHtml = [
    `<option value="">${esc(ft.allRegions)}</option>`,
    ...regEntries.map(([rk, cnt]) =>
      `<option value="${esc(rk)}"${curReg === rk ? ' selected' : ''}>${esc(fixRegLabel(rk, lang))} (${cnt.toLocaleString()})</option>`
    ),
  ].join('')

  const bmSelHtml = bmEntries.length > 1
    ? `<select class="fsel" id="fix-bm" aria-label="${esc(ft.allBookmarks)}">`
      + `<option value="">${esc(ft.allBookmarks)}</option>`
      + bmEntries.map(([bk, cnt]) => `<option value="${esc(bk)}"${curBm === bk ? ' selected' : ''}>${esc(bk)} (${cnt.toLocaleString()})</option>`).join('')
      + `</select>`
    : ''

  const aliveBtnHtml = game === 'ck3'
    ? `<button type="button" class="fix-bio-toggle${onlyAlive ? ' on' : ''}" id="fix-alive" aria-pressed="${onlyAlive ? 'true' : 'false'}">${esc(ft.aliveAtBm)}</button>`
    : ''

  slot.innerHTML = `<div class="fix-explorer">`
    + `<div class="tfacets"><div class="fpills" role="group" aria-label="${esc(ft.allCats)}">${catPillsHtml}</div></div>`
    + `<div class="fix-bar">`
    + `<input class="t-q" id="fix-q" type="search" value="${esc(query)}" placeholder="${esc(ft.searchPh)}" autocomplete="off" spellcheck="false" />`
    + `<select class="fsel" id="fix-reg" aria-label="${esc(ft.allRegions)}">${regOptsHtml}</select>`
    + bmSelHtml
    + aliveBtnHtml
    + `<button type="button" class="fix-bio-toggle${onlyBio ? ' on' : ''}" id="fix-bio" aria-pressed="${onlyBio ? 'true' : 'false'}">${esc(ft.onlyBio)}</button>`
    + `<span class="t-cnt" id="fix-cnt"></span>`
    + `</div>`
    + `<div class="fix-list-wrap" id="fix-wrap"><div id="fix-rows"></div></div>`
    + `</div>`

  const wrap = slot.querySelector('#fix-wrap')
  const rowsEl = slot.querySelector('#fix-rows')
  const cntEl = slot.querySelector('#fix-cnt')
  const qInput = slot.querySelector('#fix-q')
  const regSel = slot.querySelector('#fix-reg')
  const bmSel = slot.querySelector('#fix-bm')
  const aliveBtn = slot.querySelector('#fix-alive')
  const bioBtn = slot.querySelector('#fix-bio')

  let filtered = []
  let renderedCount = 0
  const openIds = new Set()

  function syncUrl() {
    const u = new URL(location.href)
    const setOrDel = (k, v) => { if (v) u.searchParams.set(k, v); else u.searchParams.delete(k) }
    setOrDel('cat', curCat)
    setOrDel('reg', curReg)
    setOrDel('bm', curBm)
    setOrDel('alive', onlyAlive ? '1' : '')
    setOrDel('bio', onlyBio ? '1' : '')
    setOrDel('q', query.trim())
    const next = u.pathname + (u.searchParams.toString() ? `?${u.searchParams.toString()}` : '') + u.hash
    if (next !== location.pathname + location.search + location.hash) {
      try { history.replaceState(history.state, '', next) } catch { /* ignore */ }
    }
  }

  function renderRowHtml(it) {
    const isOpen = openIds.has(it.id)
    const titleHtml = itemTitleHtml(it, data, nmMap, game, lang)
    const subBits = [fixCatLabel(it.cat, lang)]
    if (it.reg) subBits.push(fixRegLabel(it.reg, lang))
    if (game === 'ck3' && Array.isArray(it.bm) && it.bm.length) subBits.push(it.bm.join(' / '))

    const opsHtml = (it.ops || []).map((op) => renderOpHtml(op, data, nmMap, game, lang, ft)).join('')
    const noteText = pickLoc(it.note, lang)
    const srcHtml = (it.src && /^https?:\/\//i.test(it.src))
      ? `<a href="${esc(it.src)}" target="_blank" rel="noopener">${esc(ft.source)} ↗</a>`
      : ''

    const detailHtml = isOpen
      ? `<div class="fix-row-detail">`
        + (noteText ? `<p>${esc(noteText)}</p>` : '')
        + srcHtml
        + `<span class="fix-row-id">${esc(it.t || it.id)}</span>`
        + `</div>`
      : ''

    return `<div class="fix-row${isOpen ? ' open' : ''}" data-fid="${esc(it.id)}">`
      + `<div class="fix-row-left">`
      + `<div class="fix-row-title">${titleHtml}</div>`
      + `<div class="fix-row-sub">${subBits.map((b) => `<span>${esc(b)}</span>`).join('')}</div>`
      + `</div>`
      + `<div class="fix-row-ops">${opsHtml}</div>`
      + `<div class="fix-chev" aria-hidden="true">${isOpen ? '−' : '+'}</div>`
      + detailHtml
      + `</div>`
  }

  function renderMore() {
    if (renderedCount >= filtered.length) return
    const nextEnd = Math.min(filtered.length, renderedCount + PAGE_SIZE)
    const chunk = []
    for (let i = renderedCount; i < nextEnd; i++) chunk.push(renderRowHtml(filtered[i]))
    rowsEl.insertAdjacentHTML('beforeend', chunk.join(''))
    renderedCount = nextEnd
  }

  function applyFilters() {
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
    filtered = items.filter((it) => {
      if (curCat && it.cat !== curCat) return false
      if (curReg && it.reg !== curReg) return false
      if (curBm && !(it.bm || []).map(String).includes(curBm)) return false
      if (onlyAlive && !(Array.isArray(it.bm) && it.bm.length > 0)) return false
      if (onlyBio && !it.bio) return false
      for (const term of terms) if (!it._hay.includes(term)) return false
      return true
    })
    cntEl.textContent = t.rowsCount(filtered.length, items.length)
    rowsEl.innerHTML = ''
    renderedCount = 0
    wrap.scrollTop = 0
    if (!filtered.length) {
      rowsEl.innerHTML = `<div class="fix-empty">${esc(ft.noMatch)}</div>`
    } else {
      renderMore()
    }
    syncUrl()
  }

  slot.querySelectorAll('.fpill[data-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      curCat = btn.dataset.cat || ''
      slot.querySelectorAll('.fpill[data-cat]').forEach((b) => b.classList.toggle('on', (b.dataset.cat || '') === curCat))
      applyFilters()
    })
  })
  regSel?.addEventListener('change', () => { curReg = regSel.value; applyFilters() })
  bmSel?.addEventListener('change', () => { curBm = bmSel.value; applyFilters() })
  aliveBtn?.addEventListener('click', () => {
    onlyAlive = !onlyAlive
    aliveBtn.classList.toggle('on', onlyAlive)
    aliveBtn.setAttribute('aria-pressed', onlyAlive ? 'true' : 'false')
    applyFilters()
  })
  bioBtn?.addEventListener('click', () => {
    onlyBio = !onlyBio
    bioBtn.classList.toggle('on', onlyBio)
    bioBtn.setAttribute('aria-pressed', onlyBio ? 'true' : 'false')
    applyFilters()
  })
  let qTimer = null
  qInput?.addEventListener('input', () => {
    clearTimeout(qTimer)
    qTimer = setTimeout(() => { query = qInput.value; applyFilters() }, 90)
  })

  wrap.addEventListener('scroll', () => {
    if (wrap.scrollTop + wrap.clientHeight >= wrap.scrollHeight - 260) renderMore()
  }, { passive: true })

  rowsEl.addEventListener('click', (e) => {
    if (e.target.closest('a')) return
    const row = e.target.closest('.fix-row[data-fid]')
    if (!row) return
    const fid = row.dataset.fid
    if (openIds.has(fid)) openIds.delete(fid)
    else openIds.add(fid)
    const it = filtered.find((x) => x.id === fid)
    if (it) row.outerHTML = renderRowHtml(it)
  })

  applyFilters()
  return { destroy() {} }
}
