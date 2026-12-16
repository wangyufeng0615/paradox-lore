import test from 'node:test'
import assert from 'node:assert/strict'
import { GAMES, KINDS, LANG_CODES, gameKinds, kindLabel, modKinds } from '../web/src/shared.js'
import { handleSuggestionsApi } from '../worker/suggestions.js'

test('CK3 hegemony is registered first and localized in all 11 UI languages', () => {
  assert.equal(GAMES.ck3.kinds[0], 'hegemony')
  assert.ok(KINDS.hegemony)
  for (const lang of LANG_CODES) {
    assert.ok(KINDS.hegemony[lang], `missing hegemony label for ${lang}`)
    assert.equal(kindLabel('hegemony', lang), KINDS.hegemony[lang])
  }
  assert.equal(kindLabel('hegemony', 'en'), 'Hegemonies')
  assert.equal(kindLabel('hegemony', 'zh'), '霸权')
})

test('gameKinds, modKinds, and kindLabel handle unknown future upstream kinds cleanly', () => {
  const buildGames = {
    ck3: {
      counts: { hegemony: 8, county: 3538, future_tier: 4 },
      kinds: ['hegemony', 'county', 'future_tier'],
    },
    eu5: {
      counts: { location: 28573, character: 8209, country: 2448, new_eu5_kind: 12 },
    },
  }
  const ck3Kinds = gameKinds('ck3', buildGames)
  assert.ok(ck3Kinds.includes('hegemony'))
  assert.ok(ck3Kinds.includes('future_tier'))
  assert.equal(kindLabel('future_tier', 'en'), 'Future Tier')
  assert.equal(kindLabel('future_tier', 'zh'), 'Future Tier')

  const ck3ModKinds = modKinds('3846107142', buildGames)
  assert.ok(ck3ModKinds.includes('hegemony'))
  assert.ok(ck3ModKinds.includes('future_tier'))

  const eu5ExpModKinds = modKinds('3838927963', buildGames)
  assert.ok(eu5ExpModKinds.includes('new_eu5_kind'))
  assert.ok(!eu5ExpModKinds.includes('location'))
  assert.ok(!eu5ExpModKinds.includes('character'))
})

test('suggestions API accepts CK3 hegemony and dynamically synced future kinds', async () => {
  const fakeDb = {
    prepare() {
      return {
        all: async () => ({ results: [] }),
        bind() { return this },
        first: async () => ({ cnt: 0 }),
        run: async () => ({ meta: { changes: 1 } }),
      }
    },
  }
  const env = { DB: fakeDb }
  const makeReq = (kind, entryId) => new Request('https://lore.wangyufeng.org/_api/suggestions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.10' },
    body: JSON.stringify({
      game: 'ck3',
      kind,
      entry_id: entryId,
      lang: 'zh',
      category: 'improvement',
      suggested_text: '更新后的中华霸权历史简介，补充制度背景。',
      credit_consent: false,
    }),
  })
  const resolveEntry = async (g, k, id) => ({
    name: id === 'h_china' ? '中华' : 'Future Entry',
    text: '原始简介文本。',
    meta: { mod: '3846107142' },
  })

  const r1 = await handleSuggestionsApi(makeReq('hegemony', 'h_china'), env, { waitUntil() {} }, resolveEntry, null)
  assert.equal(r1.status, 201)

  const buildGames = { ck3: { counts: { future_tier: 2 }, kinds: ['hegemony', 'future_tier'] } }
  const r2 = await handleSuggestionsApi(makeReq('future_tier', 'f_test'), env, { waitUntil() {} }, resolveEntry, buildGames)
  assert.equal(r2.status, 201)

  const r3 = await handleSuggestionsApi(makeReq('unknown_not_in_build', 'x'), env, { waitUntil() {} }, resolveEntry, buildGames)
  assert.equal(r3.status, 400)
})
