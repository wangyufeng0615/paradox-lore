// GitHub REST API helper for creating player edit contribution PRs on paradox-lore.
// Zero third-party dependencies; uses Cloudflare Workers Web Crypto / fetch APIs.
import { GAMES, MODS, SITE, entryPath } from '../web/src/shared.js'

export const DEFAULT_GITHUB_REPO = 'wangyufeng0615/paradox-lore'
const GH_TIMEOUT_MS = 8000

const PLATFORM_LABELS = {
  workshop: { zh: '创意工坊', en: 'Steam Workshop' },
  bilibili: { zh: 'B 站', en: 'Bilibili' },
  reddit: { zh: 'Reddit', en: 'Reddit' },
  github: { zh: 'GitHub', en: 'GitHub' },
  wiki: { zh: 'Lore 百科', en: 'Lore Wiki' },
  other: { zh: '社区玩家', en: 'Community' },
}

const CATEGORY_LABELS = {
  correction: { zh: '史实纠错', en: 'Factual Correction' },
  improvement: { zh: '润色扩写', en: 'Expansion / Polish' },
  translation: { zh: '翻译改进', en: 'Translation Improvement' },
  other: { zh: '其他建议', en: 'Other' },
}

function toBase64Utf8(str) {
  const bytes = new TextEncoder().encode(str)
  let bin = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(bin)
}

function safeSlug(str, maxLen = 40) {
  return String(str || 'entry')
    .replace(/[^A-Za-z0-9_.-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLen) || 'entry'
}

function formatUtcStamp(iso) {
  return iso.replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z').replace('T', '-').replace('Z', '')
}

// Compute a backtick fence strictly longer than any backtick run inside text (prevents fence escape).
export function safeFence(text) {
  let maxRun = 2
  const matches = String(text || '').match(/`+/g)
  if (matches) {
    for (const m of matches) if (m.length > maxRun) maxRun = m.length
  }
  return '`'.repeat(maxRun + 1)
}

// Neutralize @mentions and raw HTML tags in untrusted user prose rendered into GitHub Markdown.
export function neutralizeMarkdown(text) {
  return String(text || '')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/(^|[\s([{"'.,;:])@([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))/g, '$1@\u200b$2')
    .replace(/!\[/g, '\\![')
}

function lineDiffPreview(originalText, suggestedText) {
  const oldLines = (originalText || '').replace(/\r\n/g, '\n').split('\n')
  const newLines = (suggestedText || '').replace(/\r\n/g, '\n').split('\n')
  const out = []
  let i = 0
  while (i < oldLines.length && i < newLines.length && oldLines[i] === newLines[i]) i++
  let j = 0
  while (
    j < oldLines.length - i &&
    j < newLines.length - i &&
    oldLines[oldLines.length - 1 - j] === newLines[newLines.length - 1 - j]
  ) j++
  if (i > 0) out.push(`  ${oldLines[i - 1]}`)
  for (let k = i; k < oldLines.length - j; k++) out.push(`- ${oldLines[k]}`)
  for (let k = i; k < newLines.length - j; k++) out.push(`+ ${newLines[k]}`)
  if (j > 0) out.push(`  ${oldLines[oldLines.length - j]}`)
  return out.join('\n')
}

export function buildContributionFilePath({ game, kind, entryId, lang, createdAt, id }) {
  const stamp = formatUtcStamp(createdAt)
  const shortId = id.slice(0, 8)
  const safeId = safeSlug(entryId, 60)
  return `contributions/entries/${game}/${kind}/${safeId}--${lang}--${stamp}-${shortId}.json`
}

export function buildContributionPayload({
  id, createdAt, game, kind, entryId, lang, entryName, modId,
  category, originalText, suggestedText, reason, sources,
  creditConsent, creditName, creditPlatform, creditUrl,
}) {
  const mod = MODS[modId] || {}
  const consent = Boolean(creditConsent && creditName)
  const platform = consent && PLATFORM_LABELS[creditPlatform] ? creditPlatform : 'other'
  return {
    schema_version: 1,
    id,
    created_at: createdAt,
    entry: {
      game,
      kind,
      entry_id: entryId,
      lang,
      entry_name: entryName || entryId,
      mod_id: String(modId || ''),
      mod_repo: mod.repo || '',
      mod_version: mod.ver || '',
      wiki_url: `${SITE}${entryPath(lang, game, kind, entryId)}`,
    },
    change: {
      category,
      original_text: originalText,
      suggested_text: suggestedText,
      reason: reason || '',
      sources: Array.isArray(sources) ? sources : [],
    },
    credit: {
      consent,
      display_name: consent ? creditName : '',
      platform: consent ? platform : 'anonymous',
      profile_url: consent ? (creditUrl || '') : '',
    },
    meta: {
      submitted_via: 'lore.wangyufeng.org',
    },
  }
}

export function buildPrTitle(payload) {
  const { game, lang, entry_name: name, entry_id: eid } = payload.entry
  const cat = payload.change.category
  const label = name && name !== eid ? `${name} (${eid})` : eid
  return `[Lore Edit][${game.toUpperCase()}][${lang}] ${label}: ${cat}`.slice(0, 140)
}

export function buildPrBody(payload, filePath) {
  const e = payload.entry
  const c = payload.change
  const cr = payload.credit
  const catLabel = CATEGORY_LABELS[c.category] || CATEGORY_LABELS.other
  const plat = PLATFORM_LABELS[cr.platform] || PLATFORM_LABELS.other
  const gameName = GAMES[e.game]?.name?.en || e.game.toUpperCase()
  const wsUrl = e.mod_id ? `https://steamcommunity.com/sharedfiles/filedetails/?id=${e.mod_id}` : ''
  const diffText = lineDiffPreview(c.original_text, c.suggested_text).slice(0, 5000)
  const diffFence = safeFence(diffText)
  const safeName = String(cr.display_name || '').replace(/[`[\]\r\n]/g, '')

  const creditLines = cr.consent
    ? [
        `- **Public Credit Consent / 公开致谢同意**: Yes`,
        `- **Display Name / 致谢署名**: \`${safeName}\``,
        `- **Platform / 来源平台**: ${plat.en} (${plat.zh})`,
        `- **Profile URL / 主页链接**: ${cr.profile_url ? `<${cr.profile_url}>` : '(none)'}`,
      ]
    : [
        `- **Public Credit Consent / 公开致谢同意**: No (Anonymous contribution / 匿名贡献，不公开署名与主页链接)`,
      ]

  const sourceBlock = c.sources.length
    ? c.sources.map((u) => `- <${u}>`).join('\n')
    : '- (none provided)'

  return [
    `## Lore Entry Edit Proposal`,
    ``,
    `| Field | Value |`,
    `|---|---|`,
    `| Game / Mod | ${gameName} (${e.mod_repo || e.mod_id || 'unknown'} v${e.mod_version || '?'}) |`,
    `| Entry | **${neutralizeMarkdown(e.entry_name)}** (\`${e.kind}/${e.entry_id}\`, lang: \`${e.lang}\`) |`,
    `| Category | ${catLabel.en} (${catLabel.zh}) |`,
    `| Wiki Page | ${e.wiki_url} |`,
    wsUrl ? `| Steam Workshop | ${wsUrl} |` : null,
    `| Payload File | \`${filePath}\` |`,
    ``,
    `### Text Diff`,
    `${diffFence}diff`,
    diffText,
    `${diffFence}`,
    ``,
    `### Reason / Notes`,
    c.reason ? neutralizeMarkdown(c.reason) : '(none provided)',
    ``,
    `### References`,
    sourceBlock,
    ``,
    `### Contributor Credits (致谢信息)`,
    ...creditLines,
    ``,
    `> When this PR is accepted and released in the mod, please include the credit details above in \`build/community.py\`, the wiki entry credits section, and the Steam Workshop description acknowledgments (unless anonymous).`,
    ``,
    `---`,
    `*Submitted via [lore.wangyufeng.org](${SITE}) self-service editor.*`,
  ].filter((line) => line !== null).join('\n')
}

async function ghFetch(token, repo, path, init = {}) {
  const url = `https://api.github.com/repos/${repo}${path}`
  const res = await fetch(url, {
    ...init,
    signal: init.signal || AbortSignal.timeout(GH_TIMEOUT_MS),
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'User-Agent': 'paradox-lore-worker/1.0',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(init.body ? { 'Content-Type': 'application/json; charset=utf-8' } : {}),
      ...(init.headers || {}),
    },
  })
  const text = await res.text()
  let data = null
  try { data = text ? JSON.parse(text) : null } catch { /* keep null */ }
  return { ok: res.ok, status: res.status, data, text }
}

export async function applyPrLabels(env, prNumber, labels) {
  const token = (env.GITHUB_PR_TOKEN || '').trim()
  if (!token || !prNumber || !labels?.length) return
  const repo = (env.GITHUB_REPO || DEFAULT_GITHUB_REPO).trim()
  await ghFetch(token, repo, `/issues/${prNumber}/labels`, {
    method: 'POST',
    body: JSON.stringify({ labels }),
  }).catch(() => {})
}

export async function createContributionPr(env, payload) {
  const token = (env.GITHUB_PR_TOKEN || '').trim()
  if (!token) return null
  const repo = (env.GITHUB_REPO || DEFAULT_GITHUB_REPO).trim()
  const baseBranch = (env.GITHUB_BASE_BRANCH || 'main').trim()

  const filePath = buildContributionFilePath({
    game: payload.entry.game,
    kind: payload.entry.kind,
    entryId: payload.entry.entry_id,
    lang: payload.entry.lang,
    createdAt: payload.created_at,
    id: payload.id,
  })
  const branch = `contrib/${payload.entry.game}/${safeSlug(payload.entry.entry_id, 32)}-${payload.id.slice(0, 8)}`

  // 1. Get base branch HEAD SHA
  const refRes = await ghFetch(token, repo, `/git/ref/heads/${baseBranch.split("/").map(encodeURIComponent).join("/")}`)
  if (!refRes.ok || !refRes.data?.object?.sha) {
    throw new Error(`GitHub base ref lookup failed (${refRes.status}): ${refRes.data?.message || refRes.text.slice(0, 120)}`)
  }
  const baseSha = refRes.data.object.sha

  // 2. Create contribution branch
  const mkRef = await ghFetch(token, repo, '/git/refs', {
    method: 'POST',
    body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: baseSha }),
  })
  if (!mkRef.ok) {
    throw new Error(`GitHub branch create failed (${mkRef.status}): ${mkRef.data?.message || mkRef.text.slice(0, 120)}`)
  }

  try {
    // 3. Commit JSON payload file to branch
    const creditTag = payload.credit.consent ? `by ${payload.credit.display_name}` : 'anonymous'
    const commitMsg = `contrib(${payload.entry.game}/${payload.entry.lang}): edit ${payload.entry.kind}/${payload.entry.entry_id} (${creditTag})`
    const contentJson = JSON.stringify(payload, null, 2) + '\n'
    const putRes = await ghFetch(token, repo, `/contents/${filePath}`, {
      method: 'PUT',
      body: JSON.stringify({
        message: commitMsg,
        content: toBase64Utf8(contentJson),
        branch,
      }),
    })
    if (!putRes.ok) {
      throw new Error(`GitHub file commit failed (${putRes.status}): ${putRes.data?.message || putRes.text.slice(0, 120)}`)
    }

    // 4. Open Pull Request
    const prRes = await ghFetch(token, repo, '/pulls', {
      method: 'POST',
      body: JSON.stringify({
        title: buildPrTitle(payload),
        head: branch,
        base: baseBranch,
        body: buildPrBody(payload, filePath),
      }),
    })
    if (!prRes.ok || !prRes.data?.html_url) {
      throw new Error(`GitHub PR create failed (${prRes.status}): ${prRes.data?.message || prRes.text.slice(0, 120)}`)
    }

    return {
      pr_number: prRes.data.number,
      pr_url: prRes.data.html_url,
      pr_branch: branch,
      file_path: filePath,
      labels: ['lore-edit', payload.entry.game, payload.change.category],
    }
  } catch (err) {
    // Clean up orphan branch if commit or PR creation failed
    await ghFetch(token, repo, `/git/refs/heads/${branch.split("/").map(encodeURIComponent).join("/")}`, {
      method: 'DELETE',
    }).catch(() => {})
    throw err
  }
}
