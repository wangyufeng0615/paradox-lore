import assert from 'node:assert/strict'
import { buildContributionPayload, buildPrTitle, buildPrBody, createContributionPr, safeFence, neutralizeMarkdown } from '../worker/github.js'
import { normalizeClientIp } from '../worker/suggestions.js'

// 1. Public credit payload & PR body
const p1 = buildContributionPayload({
  id: 'abcdef12-0000-4000-8000-000000000001',
  createdAt: '2026-12-15T10:00:00.000Z',
  game: 'eu5',
  kind: 'location',
  entryId: 'paris',
  lang: 'zh',
  entryName: '巴黎',
  modId: '3830305546',
  category: 'correction',
  originalText: '旧文本第一行\n旧文本第二行',
  suggestedText: '旧文本第一行\n新文本第二行',
  reason: '修正年代',
  sources: ['https://www.paris.fr/'],
  creditConsent: true,
  creditName: '深蓝玩家',
  creditPlatform: 'bilibili',
  creditUrl: 'https://space.bilibili.com/12345',
})
assert.equal(p1.credit.consent, true)
assert.equal(p1.credit.display_name, '深蓝玩家')
assert.equal(p1.entry.mod_repo, 'eu5-location-descriptions')
const title = buildPrTitle(p1)
assert.ok(title.includes('[Lore Edit][EU5][zh]') && title.includes('paris'))
const body = buildPrBody(p1, 'contributions/entries/eu5/location/paris--zh--test.json')
assert.ok(body.includes('深蓝玩家') && body.includes('https://space.bilibili.com/12345'))
assert.ok(body.includes('- 旧文本第二行') && body.includes('+ 新文本第二行'))

// 2. Anonymous payload strips name & profile_url
const p2 = buildContributionPayload({
  id: 'abcdef12-0000-4000-8000-000000000002',
  createdAt: '2026-12-15T10:01:00.000Z',
  game: 'ck3',
  kind: 'county',
  entryId: 'c_roma',
  lang: 'en',
  entryName: 'Rome',
  modId: '3846107142',
  category: 'improvement',
  originalText: 'Old',
  suggestedText: 'New expanded text',
  reason: '',
  sources: [],
  creditConsent: false,
  creditName: 'ShouldBeStripped',
  creditPlatform: 'workshop',
  creditUrl: 'https://example.com/should-not-appear',
})
assert.equal(p2.credit.consent, false)
assert.equal(p2.credit.display_name, '')
assert.equal(p2.credit.profile_url, '')
const anonBody = buildPrBody(p2, 'contributions/entries/ck3/county/c_roma--en--test.json')
assert.ok(!anonBody.includes('ShouldBeStripped'))
assert.ok(anonBody.includes('Anonymous'))

// 3. Mocked 5-step GitHub API PR creation
const calls = []
const origFetch = globalThis.fetch
globalThis.fetch = async (url, init = {}) => {
  calls.push({ url, method: init.method || 'GET', body: init.body ? JSON.parse(init.body) : null })
  if (url.endsWith('/git/ref/heads/main')) {
    return new Response(JSON.stringify({ object: { sha: 'deadbeef1234' } }), { status: 200 })
  }
  if (url.endsWith('/git/refs')) {
    return new Response(JSON.stringify({ ref: 'refs/heads/contrib/...' }), { status: 201 })
  }
  if (url.includes('/contents/contributions/entries/')) {
    return new Response(JSON.stringify({ content: { path: 'ok' } }), { status: 201 })
  }
  if (url.endsWith('/pulls')) {
    return new Response(JSON.stringify({ number: 42, html_url: 'https://github.com/wangyufeng0615/paradox-lore/pull/42' }), { status: 201 })
  }
  if (url.endsWith('/issues/42/labels')) {
    return new Response(JSON.stringify([{ name: 'lore-edit' }]), { status: 200 })
  }
  throw new Error(`Unexpected fetch: ${url}`)
}
try {
  const res = await createContributionPr({ GITHUB_PR_TOKEN: 'ghp_test_mock' }, p1)
  assert.equal(res.pr_number, 42)
  assert.equal(res.pr_url, 'https://github.com/wangyufeng0615/paradox-lore/pull/42')
  assert.equal(calls.length, 4)
  assert.deepEqual(res.labels, ['lore-edit', 'eu5', 'correction'])
  // Verify UTF-8 round-trip of Base64 commit content
  const decoded = Buffer.from(calls[2].body.content, 'base64').toString('utf8')
  const parsed = JSON.parse(decoded)
  assert.equal(parsed.credit.display_name, '深蓝玩家')
  assert.equal(parsed.entry.entry_name, '巴黎')
} finally {
  globalThis.fetch = origFetch
}


// 4. Fence escape & @mention / HTML neutralization
assert.equal(safeFence('plain'), '```')
assert.equal(safeFence('has ``` triple'), '````')
const neut = neutralizeMarkdown('cc @octocat <img src=x> ![pic](https://evil)')
assert.ok(!neut.includes('@octocat') && neut.includes('@\u200boctocat'))
assert.ok(!neut.includes('<img') && neut.includes('&lt;img'))
assert.ok(neut.includes('\\!['))

// 5. IPv6 /64 normalization
assert.equal(normalizeClientIp('2001:db8:85a3::8a2e:370:7334'), '2001:0db8:85a3:0000::/64')
assert.equal(normalizeClientIp('2001:db8:85a3:0:ffff:ffff:ffff:ffff'), '2001:0db8:85a3:0000::/64')
assert.equal(normalizeClientIp('1.2.3.4'), '1.2.3.4')

// 6. Orphan branch cleanup when commit step fails
const cleanCalls = []
globalThis.fetch = async (url, init = {}) => {
  cleanCalls.push({ method: init.method || 'GET', url })
  if (url.endsWith('/git/ref/heads/main')) return new Response(JSON.stringify({ object: { sha: 'abc' } }), { status: 200 })
  if (url.endsWith('/git/refs')) return new Response(JSON.stringify({ ref: 'refs/heads/x' }), { status: 201 })
  if (url.includes('/contents/')) return new Response('boom', { status: 500 })
  if (init.method === 'DELETE') return new Response('', { status: 204 })
  throw new Error('unexpected ' + url)
}
try {
  await assert.rejects(() => createContributionPr({ GITHUB_PR_TOKEN: 'ghp_test' }, p1))
  assert.ok(cleanCalls.some((c) => c.method === 'DELETE' && c.url.includes('/git/refs/heads/contrib/')))
} finally {
  globalThis.fetch = origFetch
}

console.log('test_github_worker.mjs: ALL PASSED')
