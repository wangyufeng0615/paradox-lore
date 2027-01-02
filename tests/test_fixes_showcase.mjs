import test from 'node:test'
import assert from 'node:assert/strict'
import {
  CK3_FIXES_MOD_ID, EU5_FIXES_MOD_ID, GAMES, MODS, LANG_CODES,
  FIX_UI, FIX_CATS, FIX_REGIONS, FIX_RELS, FIX_FIELDS,
  fixesPath, modPrimaryPath, modCount, modKinds, fixUi, fixCatLabel, fixRegLabel,
} from '../web/src/shared.js'

test('CK3 and EU5 relationship fix mods are registered as showcase mods without polluting encyclopedia kinds', () => {
  assert.equal(CK3_FIXES_MOD_ID, '3868481531')
  assert.equal(EU5_FIXES_MOD_ID, '3868481988')
  assert.ok(GAMES.ck3.mods.includes(CK3_FIXES_MOD_ID))
  assert.ok(GAMES.eu5.mods.includes(EU5_FIXES_MOD_ID))
  assert.equal(MODS[CK3_FIXES_MOD_ID].showcase, 'fixes')
  assert.equal(MODS[EU5_FIXES_MOD_ID].showcase, 'fixes')
  assert.deepEqual(modKinds(CK3_FIXES_MOD_ID), [])
  assert.deepEqual(modKinds(EU5_FIXES_MOD_ID), [])
  assert.ok(!GAMES.ck3.kinds.includes('fixes'))
  assert.ok(!GAMES.eu5.kinds.includes('fixes'))
})

test('fixesPath, modPrimaryPath, and modCount route showcase mods cleanly', () => {
  assert.equal(fixesPath('zh', 'ck3'), '/zh/ck3/fixes')
  assert.equal(fixesPath('en', 'eu5'), '/en/eu5/fixes')
  assert.equal(modPrimaryPath('zh', 'ck3', CK3_FIXES_MOD_ID), '/zh/ck3/fixes')
  assert.equal(modPrimaryPath('en', 'eu5', EU5_FIXES_MOD_ID), '/en/eu5/fixes')
  assert.equal(modPrimaryPath('en', 'ck3', '3865758641'), '/en/ck3/list/event')
  const buildFixes = { ck3: { total: 1974 }, eu5: { total: 456 } }
  assert.equal(modCount(CK3_FIXES_MOD_ID, null, buildFixes), 1974)
  assert.equal(modCount(EU5_FIXES_MOD_ID, null, buildFixes), 456)
})

test('all 11 UI languages have localized FIX_UI copy with zero em-dashes and zero emoji', () => {
  const EM_DASH_RE = /——|—|--/
  const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u
  for (const lang of LANG_CODES) {
    assert.ok(FIX_UI[lang], `missing FIX_UI[${lang}]`)
    const ft = fixUi(lang)
    for (const [k, v] of Object.entries(ft)) {
      if (typeof v !== 'string') continue
      assert.ok(!EM_DASH_RE.test(v), `FIX_UI.${lang}.${k} contains em-dash: ${v}`)
      assert.ok(!EMOJI_RE.test(v), `FIX_UI.${lang}.${k} contains emoji: ${v}`)
    }
    assert.ok(MODS[CK3_FIXES_MOD_ID][lang], `missing CK3 fixes mod name for ${lang}`)
    assert.ok(MODS[EU5_FIXES_MOD_ID][lang], `missing EU5 fixes mod name for ${lang}`)
  }
  for (const dict of [FIX_CATS, FIX_REGIONS, FIX_RELS, FIX_FIELDS]) {
    for (const [k, vals] of Object.entries(dict)) {
      for (const [l, v] of Object.entries(vals)) {
        assert.ok(!EM_DASH_RE.test(v), `${k}.${l} contains em-dash: ${v}`)
        assert.ok(!EMOJI_RE.test(v), `${k}.${l} contains emoji: ${v}`)
      }
    }
  }
  assert.equal(fixCatLabel('parents', 'zh'), '父母与家谱')
  assert.equal(fixRegLabel('east_asia', 'en'), 'East Asia')
})
