// 词条页自助编辑弹窗（按需懒加载，首屏零开销；支持页面直接改 + AI Agent 协作双路径）
import { ui, esc, gameName, kindLabel, LANG_MAP, SITE, entryPath } from './shared.js'

const STORAGE_KEY = 'paradox_lore_credit_v1'
const DRAFT_PREFIX = 'paradox_lore_draft_v1:'
const DEFAULT_GH_REPO = 'wangyufeng0615/paradox-lore'

let configPromise = null
let turnstileScriptPromise = null
let activeOverlay = null
let activeKeyHandler = null

function fetchEditConfig() {
  if (!configPromise) {
    configPromise = fetch('/_api/edit-config')
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
  }
  return configPromise
}

function loadTurnstileScript() {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  if (!turnstileScriptPromise) {
    turnstileScriptPromise = new Promise((resolve, reject) => {
      let settled = false
      const done = (fn, arg) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        fn(arg)
      }
      const timer = setTimeout(() => done(reject, new Error('Turnstile timeout')), 8000)
      const s = document.createElement('script')
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      s.async = true
      s.defer = true
      s.onload = () => (window.turnstile ? done(resolve, window.turnstile) : done(reject, new Error('Turnstile unavailable')))
      s.onerror = () => done(reject, new Error('Turnstile blocked'))
      document.head.appendChild(s)
    }).catch((err) => {
      turnstileScriptPromise = null
      throw err
    })
  }
  return turnstileScriptPromise
}

function loadSavedCredit() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

function saveCredit(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  } catch { /* ignore private mode */ }
}

function draftKey(entry, effLang) {
  return `${DRAFT_PREFIX}${entry.game}:${entry.kind}:${entry.id}:${effLang}`
}

function loadDraft(key) {
  try { return sessionStorage.getItem(key) } catch { return null }
}

function saveDraft(key, val) {
  try {
    if (val) sessionStorage.setItem(key, val)
    else sessionStorage.removeItem(key)
  } catch { /* ignore */ }
}

function normalizeText(s) {
  return String(s || '').replace(/\r\n/g, '\n').replace(/[ \t]+\n/g, '\n').trim()
}

// ---------- 字词级精准差异对比（中英文均友好，零外部依赖） ----------
function tokenizeInline(str) {
  // 英文词/数字、空白、CJK 单字、标点分别切分，兼顾中英文阅读直觉
  const re = /[A-Za-z0-9_'-]+|\s+|[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]|./gu
  return str.match(re) || []
}

function inlineDiffHtml(oldLine, newLine) {
  const a = tokenizeInline(oldLine)
  const b = tokenizeInline(newLine)
  let pre = 0
  while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++
  let suf = 0
  while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++

  const am = a.slice(pre, a.length - suf)
  const bm = b.slice(pre, b.length - suf)
  const parts = []
  if (pre > 0) parts.push(esc(a.slice(0, pre).join('')))

  // 极长段改动兜底避免 O(n*m) 过大
  if (am.length * bm.length > 60000) {
    if (am.length) parts.push(`<del class="ed-del">${esc(am.join(''))}</del>`)
    if (bm.length) parts.push(`<ins class="ed-add">${esc(bm.join(''))}</ins>`)
  } else if (am.length || bm.length) {
    const m = am.length
    const n = bm.length
    const dp = new Uint16Array((m + 1) * (n + 1))
    const stride = n + 1
    for (let i = m - 1; i >= 0; i--) {
      const row = i * stride
      const next = (i + 1) * stride
      for (let j = n - 1; j >= 0; j--) {
        if (am[i] === bm[j]) dp[row + j] = dp[next + j + 1] + 1
        else dp[row + j] = dp[next + j] >= dp[row + j + 1] ? dp[next + j] : dp[row + j + 1]
      }
    }
    const ops = []
    let i = 0, j = 0
    while (i < m && j < n) {
      if (am[i] === bm[j]) {
        ops.push(['eq', am[i++]])
        j++
      } else if (dp[(i + 1) * stride + j] >= dp[i * stride + j + 1]) {
        ops.push(['del', am[i++]])
      } else {
        ops.push(['add', bm[j++]])
      }
    }
    while (i < m) ops.push(['del', am[i++]])
    while (j < n) ops.push(['add', bm[j++]])

    // 合并相邻同类操作，减少 DOM 碎片
    for (let k = 0; k < ops.length; ) {
      const type = ops[k][0]
      let buf = ''
      while (k < ops.length && ops[k][0] === type) buf += ops[k++][1]
      if (type === 'eq') parts.push(esc(buf))
      else if (type === 'del') parts.push(`<del class="ed-del">${esc(buf)}</del>`)
      else parts.push(`<ins class="ed-add">${esc(buf)}</ins>`)
    }
  }

  if (suf > 0) parts.push(esc(a.slice(a.length - suf).join('')))
  return parts.join('')
}

export function renderDiffHtml(oldStr, newStr, noDiffLabel) {
  const normOld = normalizeText(oldStr)
  const normNew = normalizeText(newStr)
  if (normOld === normNew) {
    return `<p class="ed-nodiff">${esc(noDiffLabel)}</p>`
  }
  const a = normOld.split(/\n{2,}/)
  const b = normNew.split(/\n{2,}/)
  const blocks = []

  // 先做段落级前后缀对齐，再对改动段落做字词级精准高亮
  let pre = 0
  while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++
  let suf = 0
  while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++

  for (let i = 0; i < pre; i++) {
    blocks.push(`<p class="ed-dp ctx">${esc(a[i])}</p>`)
  }
  const aMid = a.slice(pre, a.length - suf)
  const bMid = b.slice(pre, b.length - suf)
  const paired = Math.min(aMid.length, bMid.length)
  for (let i = 0; i < paired; i++) {
    blocks.push(`<p class="ed-dp chg">${inlineDiffHtml(aMid[i], bMid[i])}</p>`)
  }
  for (let i = paired; i < aMid.length; i++) {
    blocks.push(`<p class="ed-dp chg"><del class="ed-del">${esc(aMid[i])}</del></p>`)
  }
  for (let i = paired; i < bMid.length; i++) {
    blocks.push(`<p class="ed-dp chg"><ins class="ed-add">${esc(bMid[i])}</ins></p>`)
  }
  for (let i = a.length - suf; i < a.length; i++) {
    blocks.push(`<p class="ed-dp ctx">${esc(a[i])}</p>`)
  }
  return `<div class="ed-diff">${blocks.join('')}</div>`
}

function buildAgentPrompt(entry, lang, effLang, repo) {
  const path = entryPath(lang, entry.game, entry.kind, entry.id)
  const pageUrl = `${SITE}${path}`
  const mdUrl = `${SITE}${path}.md`
  const docsUrl = `https://github.com/${repo}/blob/main/contributions/README.md`
  const gName = gameName(entry.game, lang)
  const kName = kindLabel(entry.kind, lang)
  if (lang === 'zh') {
    return [
      `请帮我核查并完善这条《${gName}》历史百科词条：`,
      `- 词条：${entry.name || entry.id}（${kName}）`,
      `- 原文 Markdown：${mdUrl}`,
      `- 词条页面：${pageUrl}`,
      `- 元信息：game=${entry.game}, kind=${entry.kind}, id=${entry.id}, lang=${effLang}`,
      '',
      '请你：',
      '1. 读取上面的 Markdown 原文，对照权威历史资料核查史实、年份、拼写或表达，并按需要润色/补充（保持游戏年代与百科文风）。',
      `2. 如果你有 GitHub 权限，请按规范 ${docsUrl} 在仓库 ${repo} 提交一个包含修改 JSON 的 PR，站主审核后会同步进游戏 Mod 与百科。`,
      '3. 如果你暂时没有 GitHub 权限，请直接把修改后的完整正文、修改说明和参考链接发给我，我直接贴回网页提交即可。',
    ].join('\n')
  }
  return [
    `Please help review and improve this historical wiki entry for ${gName}:`,
    `- Entry: ${entry.name || entry.id} (${kName})`,
    `- Source Markdown: ${mdUrl}`,
    `- Entry page: ${pageUrl}`,
    `- Metadata: game=${entry.game}, kind=${entry.kind}, id=${entry.id}, lang=${effLang}`,
    '',
    'Please:',
    '1. Read the Markdown source above, verify historical facts/dates/phrasing against reliable sources, and draft an improved plain-text version matching the game era and encyclopedic tone.',
    `2. If you have GitHub access, open a PR to ${repo} following ${docsUrl} (the site owner reviews all PRs before syncing to the mod and wiki).`,
    '3. Otherwise, give me the complete revised text, a short reason, and reference URLs so I can paste it straight into the web editor.',
  ].join('\n')
}

async function copyText(str) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(str)
    return true
  }
  const tmp = document.createElement('textarea')
  tmp.value = str
  tmp.style.position = 'fixed'
  tmp.style.opacity = '0'
  document.body.appendChild(tmp)
  tmp.select()
  const ok = document.execCommand('copy')
  tmp.remove()
  return ok
}

function forceCloseEditor() {
  if (activeKeyHandler) {
    document.removeEventListener('keydown', activeKeyHandler)
    activeKeyHandler = null
  }
  if (!activeOverlay) return
  const el = activeOverlay
  activeOverlay = null
  document.body.classList.remove('ed-open')
  el.remove()
}

export async function openEntryEditor(entry, opts = {}) {
  forceCloseEditor()
  const lang = entry.lang || document.documentElement.dataset.lang || 'en'
  const effLang = entry.effLang || lang
  const t = ui(lang)
  const saved = loadSavedCredit()
  const defaultName = saved.name || ''
  const defaultPlatform = saved.platform || 'workshop'
  const defaultUrl = saved.url || ''
  const origText = normalizeText(entry.text || '')
  const dKey = draftKey(entry, effLang)
  const savedDraft = loadDraft(dKey)
  const hasRestoredDraft = Boolean(savedDraft && normalizeText(savedDraft) !== origText)
  const initialText = hasRestoredDraft ? savedDraft : origText

  const gLabel = gameName(entry.game, lang)
  const kLabel = kindLabel(entry.kind, lang)
  const effLangNative = LANG_MAP[effLang]?.native || effLang
  const isFallback = Boolean(entry.isFallback) || effLang !== lang
  const initialTab = opts.initialTab === 'agent' ? 'agent' : 'write'
  let repoName = DEFAULT_GH_REPO

  const overlay = document.createElement('div')
  overlay.className = 'ed-backdrop'
  overlay.setAttribute('role', 'dialog')
  overlay.setAttribute('aria-modal', 'true')
  overlay.setAttribute('aria-labelledby', 'ed-title')

  const penSvg = '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 3.5a2.1 2.1 0 0 1 3 3L7.5 15.5l-4 1 1-4 9-9Z"/></svg>'
  const botSvg = '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="6.5" width="13" height="9.5" rx="2.5"/><path d="M10 3v3.5M7.5 11.2h.01M12.5 11.2h.01M7.5 13.8c.7.6 1.5.9 2.5.9s1.8-.3 2.5-.9"/></svg>'
  const diffSvg = '<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 7h10M5 13h6M14 10v6M11 13h6"/></svg>'

  overlay.innerHTML = `
    <div class="ed-panel">
      <header class="ed-head">
        <div class="ed-head-main">
          <h2 id="ed-title">${esc(t.editModalTitle)} · ${esc(entry.name || entry.id)}</h2>
          <span class="ed-meta">${esc(gLabel)} · ${esc(kLabel)} · ${esc(effLangNative)}</span>
        </div>
        <button type="button" class="ed-x" aria-label="${esc(t.editCancel)}">×</button>
      </header>

      <div class="ed-tabbar" role="tablist">
        <button type="button" class="ed-tab${initialTab === 'write' ? ' on' : ''}" role="tab" data-tab="write">${penSvg}<span>${esc(t.editWriteTab)}</span></button>
        <button type="button" class="ed-tab" role="tab" data-tab="diff">${diffSvg}<span>${esc(t.editDiffTab)}</span><span class="ed-dot" hidden></span></button>
        <button type="button" class="ed-tab${initialTab === 'agent' ? ' on' : ''}" role="tab" data-tab="agent">${botSvg}<span>${esc(t.editAgentTab)}</span></button>
      </div>

      <form class="ed-form" novalidate>
        <div class="ed-body">
          <input type="text" name="website" class="ed-hp" tabindex="-1" autocomplete="off" aria-hidden="true">

          ${isFallback ? `<div class="ed-warn">${esc(typeof t.editFallbackWarn === 'function' ? t.editFallbackWarn(effLangNative) : `Editing ${effLangNative} text.`)}</div>` : ''}

          <div class="ed-draft-bar" ${hasRestoredDraft ? '' : 'hidden'}>
            <span>${esc(t.editDraftRestored)}</span>
            <button type="button" class="ed-link-btn" data-reset-draft>${esc(t.editResetDraft)}</button>
          </div>

          <div class="ed-pane" data-pane="write" ${initialTab === 'write' ? '' : 'hidden'}>
            <textarea name="suggested_text" class="ed-ta" rows="9" required>${esc(initialText)}</textarea>

            <input type="text" name="reason" class="ed-in" maxlength="500" placeholder="${esc(t.editReasonPh)}">

            <div class="ed-credit-box">
              <input type="text" name="credit_name" class="ed-in ed-credit-name" maxlength="60" value="${esc(defaultName)}" placeholder="${esc(t.editCreditNamePh)}">
              <div class="ed-credit-extra" ${defaultName ? '' : 'hidden'}>
                <div class="ed-credit-row">
                  <select name="credit_platform" class="ed-sel">
                    <option value="workshop"${defaultPlatform === 'workshop' ? ' selected' : ''}>${esc(t.editPlatWorkshop)}</option>
                    <option value="bilibili"${defaultPlatform === 'bilibili' ? ' selected' : ''}>${esc(t.editPlatBilibili)}</option>
                    <option value="reddit"${defaultPlatform === 'reddit' ? ' selected' : ''}>${esc(t.editPlatReddit)}</option>
                    <option value="github"${defaultPlatform === 'github' ? ' selected' : ''}>${esc(t.editPlatGithub)}</option>
                    <option value="wiki"${defaultPlatform === 'wiki' ? ' selected' : ''}>${esc(t.editPlatWiki)}</option>
                    <option value="other"${defaultPlatform === 'other' ? ' selected' : ''}>${esc(t.editPlatOther)}</option>
                  </select>
                  <input type="url" name="credit_url" class="ed-in" maxlength="300" value="${esc(defaultUrl)}" placeholder="${esc(t.editCreditUrlPh)}">
                </div>
                <p class="ed-credit-hint">${esc(t.editCreditHint)}</p>
              </div>
            </div>

            <details class="ed-more">
              <summary>${esc(t.editMoreOptions)}</summary>
              <div class="ed-more-body">
                <div class="ed-cats" role="radiogroup">
                  <label class="ed-cat on"><input type="radio" name="category" value="correction" checked>${esc(t.editCatCorrection)}</label>
                  <label class="ed-cat"><input type="radio" name="category" value="improvement">${esc(t.editCatImprovement)}</label>
                  <label class="ed-cat"><input type="radio" name="category" value="translation">${esc(t.editCatTranslation)}</label>
                  <label class="ed-cat"><input type="radio" name="category" value="other">${esc(t.editCatOther)}</label>
                </div>
                <textarea name="sources" class="ed-ta-sm" rows="2" placeholder="${esc(t.editSourcesPh)}"></textarea>
              </div>
            </details>

            <div class="ed-turnstile" hidden></div>
            <p class="ed-err" role="alert" hidden></p>
          </div>

          <div class="ed-pane" data-pane="diff" hidden>
            <div class="ed-diff-wrap"></div>
          </div>

          <div class="ed-pane ed-agent-pane" data-pane="agent" ${initialTab === 'agent' ? '' : 'hidden'}>
            <p class="ed-agent-lead">${esc(t.editAgentLead)}</p>
            <textarea class="ed-agent-prompt" rows="9" readonly>${esc(buildAgentPrompt(entry, lang, effLang, repoName))}</textarea>
            <div class="ed-agent-acts">
              <button type="button" class="ed-btn-pri" data-copy-prompt>${esc(t.editAgentCopyBtn)}</button>
              <button type="button" class="ed-btn-sec" data-copy-md>${esc(t.editAgentCopyMd)}</button>
              <a class="ed-btn-sec" href="https://github.com/${esc(repoName)}/blob/main/contributions/README.md" target="_blank" rel="noopener">${esc(t.editAgentDocs)} ↗</a>
            </div>
            <button type="button" class="ed-agent-back" data-back-write>${esc(t.editAgentBack)}</button>
          </div>
        </div>

        <footer class="ed-foot" ${initialTab === 'agent' ? 'hidden' : ''}>
          <div class="ed-foot-meta">
            <span>${esc(t.editFooterHint)}</span>
            <span class="ed-sep">·</span>
            <a class="ed-gh" href="https://github.com/${esc(repoName)}/pulls" target="_blank" rel="noopener">${esc(t.editViewGhPrs)} ↗</a>
          </div>
          <div class="ed-actions">
            <button type="button" class="ed-btn-sec" data-cancel>${esc(t.editCancel)}</button>
            <button type="submit" class="ed-btn-pri ed-submit">${esc(t.editSubmit)}</button>
          </div>
        </footer>
      </form>
    </div>
  `

  document.body.appendChild(overlay)
  document.body.classList.add('ed-open')
  activeOverlay = overlay

  const form = overlay.querySelector('.ed-form')
  const ta = form.querySelector('.ed-ta')
  const diffWrap = form.querySelector('.ed-diff-wrap')
  const diffDot = overlay.querySelector('.ed-dot')
  const draftBar = form.querySelector('.ed-draft-bar')
  const nameIn = form.querySelector('input[name="credit_name"]')
  const creditExtra = form.querySelector('.ed-credit-extra')
  const errEl = form.querySelector('.ed-err')
  const submitBtn = form.querySelector('.ed-submit')
  const footEl = form.querySelector('.ed-foot')
  const tsSlot = form.querySelector('.ed-turnstile')
  const agentPromptEl = form.querySelector('.ed-agent-prompt')

  let submitted = false

  function isDirty() {
    return !submitted && normalizeText(ta.value) !== origText
  }

  function requestClose() {
    if (isDirty() && !window.confirm(t.editConfirmDiscard)) return
    forceCloseEditor()
  }

  function showErr(msg) {
    errEl.textContent = msg || ''
    errEl.hidden = !msg
  }

  function syncDirtyState() {
    const dirty = normalizeText(ta.value) !== origText
    diffDot.hidden = !dirty
    saveDraft(dKey, dirty ? ta.value : '')
    if (!dirty) draftBar.hidden = true
  }

  function switchTab(tabName) {
    overlay.querySelectorAll('.ed-tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === tabName))
    form.querySelectorAll('.ed-pane').forEach((p) => { p.hidden = p.dataset.pane !== tabName })
    footEl.hidden = tabName === 'agent'
    if (tabName === 'diff') {
      diffWrap.innerHTML = renderDiffHtml(origText, ta.value, t.editNoDiff)
    } else if (tabName === 'write') {
      ta.focus({ preventScroll: true })
    }
  }

  overlay.querySelector('.ed-x').addEventListener('click', requestClose)
  form.querySelector('[data-cancel]').addEventListener('click', requestClose)
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) requestClose()
  })
  activeKeyHandler = (e) => {
    if (e.key === 'Escape') requestClose()
  }
  document.addEventListener('keydown', activeKeyHandler)

  overlay.querySelectorAll('.ed-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab))
  })

  form.querySelector('[data-back-write]').addEventListener('click', () => switchTab('write'))

  form.querySelector('[data-reset-draft]').addEventListener('click', () => {
    ta.value = origText
    ta.scrollTop = 0
    syncDirtyState()
  })

  ta.addEventListener('input', () => {
    showErr('')
    syncDirtyState()
  })

  // 署名完全选填：填了名字自动展开平台和主页链接，留空自动匿名
  nameIn.addEventListener('input', () => {
    creditExtra.hidden = !nameIn.value.trim()
  })

  form.querySelectorAll('.ed-cat input').forEach((inp) => {
    inp.addEventListener('change', () => {
      form.querySelectorAll('.ed-cat').forEach((l) => l.classList.remove('on'))
      inp.closest('.ed-cat')?.classList.add('on')
    })
  })

  // AI Agent 快捷复制按钮
  const copyPromptBtn = form.querySelector('[data-copy-prompt]')
  copyPromptBtn.addEventListener('click', async () => {
    try {
      await copyText(agentPromptEl.value)
      copyPromptBtn.textContent = `✓ ${t.editAgentCopied}`
      setTimeout(() => { copyPromptBtn.textContent = t.editAgentCopyBtn }, 2000)
    } catch { /* ignore */ }
  })

  const copyMdBtn = form.querySelector('[data-copy-md]')
  copyMdBtn.addEventListener('click', async () => {
    const mdUrl = `${SITE}${entryPath(lang, entry.game, entry.kind, entry.id)}.md`
    try {
      await copyText(mdUrl)
      copyMdBtn.textContent = `✓ ${t.editLinkCopied}`
      setTimeout(() => { copyMdBtn.textContent = t.editAgentCopyMd }, 2000)
    } catch { /* ignore */ }
  })

  // 打开时保持正文在开头，绝不滚到末尾吞掉第一行
  syncDirtyState()
  if (initialTab === 'write') {
    ta.scrollTop = 0
    try { ta.setSelectionRange(0, 0) } catch { /* ignore */ }
  }

  // 加载后端配置（Turnstile + GitHub 仓库）
  let turnstileWidgetId = null
  let turnstileRequired = false
  let turnstileToken = ''

  const cfg = await fetchEditConfig()
  if (cfg?.github_repo) {
    repoName = cfg.github_repo
    const ghA = form.querySelector('.ed-gh')
    if (ghA) ghA.href = `https://github.com/${repoName}/pulls`
    const docsA = form.querySelector('.ed-agent-acts a')
    if (docsA) docsA.href = `https://github.com/${repoName}/blob/main/contributions/README.md`
    agentPromptEl.value = buildAgentPrompt(entry, lang, effLang, repoName)
  }
  if (cfg?.turnstile_enabled && cfg.turnstile_site_key && activeOverlay === overlay) {
    turnstileRequired = true
    tsSlot.hidden = false
    try {
      const ts = await loadTurnstileScript()
      if (activeOverlay === overlay && ts) {
        turnstileWidgetId = ts.render(tsSlot, {
          sitekey: cfg.turnstile_site_key,
          action: 'turnstile-spin-v1',
          theme: 'light',
          callback: (tok) => { turnstileToken = tok; showErr('') },
          'expired-callback': () => { turnstileToken = '' },
          'error-callback': () => { turnstileToken = ''; showErr(t.editErrTurnstileBlocked) },
        })
      }
    } catch {
      if (activeOverlay === overlay) showErr(t.editErrTurnstileBlocked)
    }
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    // 如果当前在对比页签，切回编辑页签以便展示错误或验证框
    if (form.querySelector('[data-pane="write"]').hidden) switchTab('write')
    showErr('')
    const suggestedText = ta.value.trim()
    if (suggestedText.length < 5) { showErr(t.editErrShort); return }
    if (origText && normalizeText(suggestedText) === origText) {
      showErr(t.editErrNoChange)
      return
    }
    const creditName = nameIn.value.trim()
    const creditConsent = Boolean(creditName)
    const creditPlatform = form.querySelector('select[name="credit_platform"]').value
    const creditUrl = form.querySelector('input[name="credit_url"]').value.trim()
    if (turnstileRequired && !turnstileToken) {
      showErr(t.editErrTurnstile)
      tsSlot.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }

    if (creditConsent) {
      saveCredit({ name: creditName, platform: creditPlatform, url: creditUrl })
    }

    submitBtn.disabled = true
    submitBtn.textContent = t.editSubmitting

    try {
      const payload = {
        game: entry.game,
        kind: entry.kind,
        entry_id: entry.id,
        lang: effLang,
        entry_name: entry.name || entry.id,
        mod_id: entry.mod || '',
        category: form.querySelector('input[name="category"]:checked')?.value || 'correction',
        original_text: origText,
        suggested_text: suggestedText,
        reason: form.querySelector('input[name="reason"]').value.trim(),
        sources: form.querySelector('textarea[name="sources"]').value.trim(),
        credit_consent: creditConsent,
        credit_name: creditConsent ? creditName : '',
        credit_platform: creditConsent ? creditPlatform : 'anonymous',
        credit_url: creditConsent ? creditUrl : '',
        website: form.querySelector('input[name="website"]').value,
        cf_turnstile_response: turnstileToken,
      }
      const res = await fetch('/_api/suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.ok) {
        if (window.turnstile && turnstileWidgetId !== null) {
          window.turnstile.reset(turnstileWidgetId)
          turnstileToken = ''
        }
        showErr(data?.error || `HTTP ${res.status}`)
        submitBtn.disabled = false
        submitBtn.textContent = t.editSubmit
        return
      }

      submitted = true
      saveDraft(dKey, '')
      overlay.querySelector('.ed-tabbar').hidden = true
      footEl.hidden = true

      const bodyEl = form.querySelector('.ed-body')
      const isPr = data.mode === 'pr' && data.pr_url
      const prBtn = isPr
        ? `<a class="ed-btn-pri" href="${esc(data.pr_url)}" target="_blank" rel="noopener">${esc(t.editViewPrBtn)} #${esc(String(data.pr_number))} ↗</a>`
        : ''
      const creditPreview = data.credit?.consent && data.credit?.display_name
        ? `<p class="ed-credit-ok">${esc(data.credit.display_name)}${data.credit.profile_url ? ` · <a href="${esc(data.credit.profile_url)}" target="_blank" rel="noopener">${esc(data.credit.profile_url)}</a>` : ''}</p>`
        : ''
      bodyEl.innerHTML = `
        <div class="ed-done">
          <div class="ed-done-ico" aria-hidden="true">✓</div>
          <h3>${esc(isPr ? t.editSuccessPrTitle : t.editSuccessQueueTitle)}</h3>
          <p>${esc(isPr ? t.editSuccessPrDesc : t.editSuccessQueueDesc)}</p>
          ${creditPreview}
          <div class="ed-done-act">
            ${prBtn}
            <button type="button" class="ed-btn-sec" data-close-done>${esc(t.editClose)}</button>
          </div>
        </div>
      `
      bodyEl.querySelector('[data-close-done]').addEventListener('click', forceCloseEditor)
    } catch (err) {
      showErr(String(err?.message || err))
      submitBtn.disabled = false
      submitBtn.textContent = t.editSubmit
    }
  })
}
