// 词条页自助编辑抽屉（按需懒加载，首屏零开销；提交后由 Worker 自动创建 GitHub PR）
import { ui, esc, gameShort } from './shared.js'

const STORAGE_KEY = 'paradox_lore_credit_v1'
let configPromise = null
let turnstileScriptPromise = null
let activeOverlay = null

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

function normalizeText(s) {
  return String(s || '').replace(/\r\n/g, '\n').replace(/[ \t]+\n/g, '\n').trim()
}

function renderDiffHtml(oldStr, newStr, noDiffLabel) {
  const a = normalizeText(oldStr).split('\n')
  const b = normalizeText(newStr).split('\n')
  if (a.join('\n') === b.join('\n')) {
    return `<p class="ed-nodiff">${esc(noDiffLabel)}</p>`
  }
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  let j = 0
  while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++
  const rows = []
  for (let k = Math.max(0, i - 1); k < i; k++) rows.push(`<div class="ed-dl ctx">  ${esc(a[k])}</div>`)
  for (let k = i; k < a.length - j; k++) rows.push(`<div class="ed-dl del">- ${esc(a[k])}</div>`)
  for (let k = i; k < b.length - j; k++) rows.push(`<div class="ed-dl add">+ ${esc(b[k])}</div>`)
  for (let k = a.length - j; k < Math.min(a.length, a.length - j + 1); k++) rows.push(`<div class="ed-dl ctx">  ${esc(a[k])}</div>`)
  return `<div class="ed-diff">${rows.join('')}</div>`
}

function closeEditor() {
  if (!activeOverlay) return
  const el = activeOverlay
  activeOverlay = null
  document.body.classList.remove('ed-open')
  el.remove()
}

export async function openEntryEditor(entry) {
  closeEditor()
  const lang = entry.lang || document.documentElement.dataset.lang || 'en'
  const t = ui(lang)
  const saved = loadSavedCredit()
  const defaultConsent = saved.consent !== undefined ? Boolean(saved.consent) : true
  const defaultName = saved.name || ''
  const defaultPlatform = saved.platform || 'workshop'
  const defaultUrl = saved.url || ''
  const origText = entry.text || ''
  const gShort = gameShort(entry.game, lang)

  const overlay = document.createElement('div')
  overlay.className = 'ed-backdrop'
  overlay.setAttribute('role', 'dialog')
  overlay.setAttribute('aria-modal', 'true')
  overlay.setAttribute('aria-labelledby', 'ed-title')

  overlay.innerHTML = `
    <div class="ed-panel">
      <header class="ed-head">
        <div class="ed-head-main">
          <h2 id="ed-title">${esc(t.editModalTitle)} · ${esc(entry.name || entry.id)}</h2>
          <span class="ed-meta">${esc(gShort)} · ${esc(entry.kind)}/${esc(entry.id)} · ${esc(entry.effLang || lang)}</span>
        </div>
        <button type="button" class="ed-x" aria-label="${esc(t.editCancel)}">×</button>
      </header>

      <div class="ed-body">
        <div class="ed-credit-note">${esc(t.editCreditBanner)}</div>

        <form class="ed-form" novalidate>
          <input type="text" name="website" class="ed-hp" tabindex="-1" autocomplete="off" aria-hidden="true">

          <div class="ed-cats" role="radiogroup">
            <label class="ed-cat on"><input type="radio" name="category" value="correction" checked>${esc(t.editCatCorrection)}</label>
            <label class="ed-cat"><input type="radio" name="category" value="improvement">${esc(t.editCatImprovement)}</label>
            <label class="ed-cat"><input type="radio" name="category" value="translation">${esc(t.editCatTranslation)}</label>
            <label class="ed-cat"><input type="radio" name="category" value="other">${esc(t.editCatOther)}</label>
          </div>

          <div class="ed-tabs">
            <button type="button" class="ed-tab on" data-tab="write">${esc(t.editWriteTab)}</button>
            <button type="button" class="ed-tab" data-tab="diff">${esc(t.editDiffTab)}</button>
          </div>

          <div class="ed-pane" data-pane="write">
            <textarea name="suggested_text" class="ed-ta" rows="9" maxlength="6000" required></textarea>
          </div>
          <div class="ed-pane" data-pane="diff" hidden></div>

          <div class="ed-row">
            <input type="text" name="reason" class="ed-in" maxlength="1200" placeholder="${esc(t.editReasonPh)}">
          </div>
          <div class="ed-row">
            <textarea name="sources" class="ed-ta-sm" rows="2" maxlength="1500" placeholder="${esc(t.editSourcesPh)}"></textarea>
          </div>

          <div class="ed-credit-box">
            <label class="ed-check">
              <input type="checkbox" name="credit_consent"${defaultConsent ? ' checked' : ''}>
              <span>${esc(t.editCreditConsent)}</span>
            </label>
            <div class="ed-credit-fields"${defaultConsent ? '' : ' hidden'}>
              <input type="text" name="credit_name" class="ed-in" maxlength="80" placeholder="${esc(t.editCreditNamePh)}" value="${esc(defaultName)}">
              <select name="credit_platform" class="ed-sel">
                <option value="workshop"${defaultPlatform === 'workshop' ? ' selected' : ''}>${esc(t.editPlatWorkshop)}</option>
                <option value="bilibili"${defaultPlatform === 'bilibili' ? ' selected' : ''}>${esc(t.editPlatBilibili)}</option>
                <option value="reddit"${defaultPlatform === 'reddit' ? ' selected' : ''}>${esc(t.editPlatReddit)}</option>
                <option value="github"${defaultPlatform === 'github' ? ' selected' : ''}>${esc(t.editPlatGithub)}</option>
                <option value="wiki"${defaultPlatform === 'wiki' ? ' selected' : ''}>${esc(t.editPlatWiki)}</option>
                <option value="other"${defaultPlatform === 'other' ? ' selected' : ''}>${esc(t.editPlatOther)}</option>
              </select>
              <input type="url" name="credit_url" class="ed-in" maxlength="300" placeholder="${esc(t.editCreditUrlPh)}" value="${esc(defaultUrl)}">
            </div>
          </div>

          <div class="ed-turnstile" hidden></div>
          <p class="ed-err" role="alert" hidden></p>

          <footer class="ed-foot">
            <a class="ed-gh" href="https://github.com/wangyufeng0615/paradox-lore/pulls" target="_blank" rel="noopener">${esc(t.editViewGhPrs)} ↗</a>
            <div class="ed-actions">
              <button type="button" class="ed-btn-sec" data-cancel>${esc(t.editCancel)}</button>
              <button type="submit" class="ed-btn-pri">${esc(t.editSubmit)}</button>
            </div>
          </footer>
        </form>
      </div>
    </div>
  `

  document.body.appendChild(overlay)
  document.body.classList.add('ed-open')
  activeOverlay = overlay

  const form = overlay.querySelector('.ed-form')
  const ta = form.querySelector('textarea[name="suggested_text"]')
  ta.value = origText
  const diffPane = form.querySelector('[data-pane="diff"]')
  const writePane = form.querySelector('[data-pane="write"]')
  const errEl = form.querySelector('.ed-err')
  const submitBtn = form.querySelector('.ed-btn-pri')
  const consentChk = form.querySelector('input[name="credit_consent"]')
  const creditFields = form.querySelector('.ed-credit-fields')
  const tsSlot = form.querySelector('.ed-turnstile')

  const showErr = (msg) => {
    errEl.textContent = msg
    errEl.hidden = !msg
  }

  overlay.querySelector('.ed-x').addEventListener('click', closeEditor)
  form.querySelector('[data-cancel]').addEventListener('click', closeEditor)
  overlay.addEventListener('click', (e) => { if (e.target === overlay) closeEditor() })
  const onKey = (e) => { if (e.key === 'Escape') { closeEditor(); window.removeEventListener('keydown', onKey) } }
  window.addEventListener('keydown', onKey)

  form.querySelectorAll('.ed-cat input').forEach((inp) => {
    inp.addEventListener('change', () => {
      form.querySelectorAll('.ed-cat').forEach((l) => l.classList.toggle('on', l.querySelector('input').checked))
    })
  })

  form.querySelectorAll('.ed-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.tab
      form.querySelectorAll('.ed-tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === mode))
      writePane.hidden = mode !== 'write'
      diffPane.hidden = mode !== 'diff'
      if (mode === 'diff') diffPane.innerHTML = renderDiffHtml(origText, ta.value, t.editNoDiff)
    })
  })

  consentChk.addEventListener('change', () => {
    creditFields.hidden = !consentChk.checked
  })

  // Load runtime config (Turnstile + GitHub PR status)
  let turnstileWidgetId = null
  let turnstileRequired = false
  let turnstileToken = ''

  const cfg = await fetchEditConfig()
  if (cfg?.github_repo) {
    const ghA = form.querySelector('.ed-gh')
    if (ghA) ghA.href = `https://github.com/${cfg.github_repo}/pulls`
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

  ta.focus()

  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    showErr('')
    const suggestedText = ta.value.trim()
    if (suggestedText.length < 5) { showErr(t.editErrShort); return }
    if (origText && normalizeText(suggestedText) === normalizeText(origText)) {
      showErr(t.editErrNoChange)
      return
    }
    const creditConsent = consentChk.checked
    const creditName = form.querySelector('input[name="credit_name"]').value.trim()
    const creditPlatform = form.querySelector('select[name="credit_platform"]').value
    const creditUrl = form.querySelector('input[name="credit_url"]').value.trim()
    if (creditConsent && !creditName) { showErr(t.editErrName); return }
    if (turnstileRequired && !turnstileToken) { showErr(t.editErrTurnstile); return }

    saveCredit({ consent: creditConsent, name: creditName, platform: creditPlatform, url: creditUrl })

    submitBtn.disabled = true
    submitBtn.textContent = t.editSubmitting

    try {
      const payload = {
        game: entry.game,
        kind: entry.kind,
        entry_id: entry.id,
        lang: entry.effLang || lang,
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

      const bodyEl = overlay.querySelector('.ed-body')
      const isPr = data.mode === 'pr' && data.pr_url
      const prBtn = isPr
        ? `<a class="ed-btn-pri" href="${esc(data.pr_url)}" target="_blank" rel="noopener">${esc(t.editViewPrBtn)} #${esc(String(data.pr_number))} ↗</a>`
        : ''
      const creditPreview = data.credit?.consent && data.credit?.display_name
        ? `<p class="ed-credit-ok">${esc(data.credit.display_name)}${data.credit.profile_url ? ` · <a href="${esc(data.credit.profile_url)}" target="_blank" rel="noopener">${esc(data.credit.profile_url)}</a>` : ''}</p>`
        : ''
      bodyEl.innerHTML = `
        <div class="ed-done">
          <h3>${esc(isPr ? t.editSuccessPrTitle : t.editSuccessQueueTitle)}</h3>
          <p>${esc(isPr ? t.editSuccessPrDesc : t.editSuccessQueueDesc)}</p>
          ${creditPreview}
          <div class="ed-done-act">
            ${prBtn}
            <button type="button" class="ed-btn-sec" data-close-done>${esc(t.editClose)}</button>
          </div>
        </div>
      `
      bodyEl.querySelector('[data-close-done]').addEventListener('click', closeEditor)
    } catch (err) {
      showErr(String(err?.message || err))
      submitBtn.disabled = false
      submitBtn.textContent = t.editSubmit
    }
  })
}
