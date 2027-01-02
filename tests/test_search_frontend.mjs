import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'
import {
  extractInitialSearchQuery,
  foldSearchText,
  formatSearchSecondary,
  prepareSearchShard,
  querySearchShards,
} from '../web/src/search-helpers.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DIST_DATA_ROOT = path.join(ROOT, 'dist', 'data')

function findBuiltDataDir() {
  if (!fs.existsSync(DIST_DATA_ROOT)) return null
  const dirs = fs.readdirSync(DIST_DATA_ROOT).filter((d) => /^[0-9a-f]{10}$/.test(d))
  return dirs.length ? path.join(DIST_DATA_ROOT, dirs[0]) : null
}

function loadBuiltShard(dataDir, game, lang) {
  const fp = path.join(dataDir, 'search', game, `${lang}.json.br`)
  const raw = JSON.parse(zlib.brotliDecompressSync(fs.readFileSync(fp)).toString('utf8'))
  return prepareSearchShard(game, raw)
}

test('foldSearchText folds diacritics, special Latin letters, hyphens, and CJK dots', () => {
  assert.equal(foldSearchText('Tōyō Kōgyō K.K.'), 'toyo kogyo k.k.')
  assert.equal(foldSearchText('Córdoba'), 'cordoba')
  assert.equal(foldSearchText('Míng'), 'ming')
  assert.equal(foldSearchText('Yuán'), 'yuan')
  assert.equal(foldSearchText('Hæsteinn'), 'haesteinn')
  assert.equal(foldSearchText('Łódź Øresund Đorđe Straße Cœur'), 'lodz oresund dorde strasse coeur')
  assert.equal(foldSearchText('İstanbul ğ ş ç'), 'istanbul g s c')
  assert.equal(foldSearchText('孙·逸仙'), '孙逸仙')
  assert.equal(foldSearchText('路易‑拿破仑'), '路易-拿破仑')
})

test('extractInitialSearchQuery reads ?q= cleanly', () => {
  assert.equal(extractInitialSearchQuery('?q=Charlemagne'), 'Charlemagne')
  assert.equal(extractInitialSearchQuery('?foo=1&q=%E6%9F%A5%E7%90%86%E6%9B%BC'), '查理曼')
  assert.equal(extractInitialSearchQuery('?q=   '), '')
  assert.equal(extractInitialSearchQuery(''), '')
})

test('formatSearchSecondary shows matched alias concisely when hit came via alias', () => {
  assert.equal(formatSearchSecondary('Karl', '卡尔·加洛林', 'Charlemagne'), 'Charlemagne')
  assert.equal(formatSearchSecondary('卡尔·加洛林', 'Karl', '查理曼'), '查理曼')
  assert.equal(formatSearchSecondary('Córdoba', '科尔多瓦', ''), '科尔多瓦')
})

test('built search shards hit Charlemagne, William, Saladin, Genghis, Toyo Kogyo, and Cordoba at the top', () => {
  const dataDir = findBuiltDataDir()
  assert.ok(dataDir, 'Expected built dist/data/<hash>/ directory')

  const ck3En = loadBuiltShard(dataDir, 'ck3', 'en')
  const ck3Zh = loadBuiltShard(dataDir, 'ck3', 'zh')
  const v3En = loadBuiltShard(dataDir, 'v3', 'en')
  const eu5En = loadBuiltShard(dataDir, 'eu5', 'en')

  const enCases = [
    [[ck3En], 'Charlemagne', 'ck3', 'character', '6392', 'Charlemagne'],
    [[ck3En], 'William the Conqueror', 'ck3', 'character', '140', 'William the Conqueror'],
    [[ck3En], 'Saladin', 'ck3', 'character', '226000', 'Saladin'],
    [[ck3En], 'Genghis', 'ck3', 'character', '125501', 'Genghis Khan'],
    [[ck3En], 'Genghis Khan', 'ck3', 'character', '125501', 'Genghis Khan'],
    [[v3En], 'Toyo Kogyo', 'v3', 'company', 'company_Mazda', ''],
    [[eu5En], 'Cordoba', 'eu5', 'country', 'CRD', ''],
  ]
  for (const [shards, query, expGame, expKind, expId, expAlias] of enCases) {
    const hits = querySearchShards(shards, query)
    assert.ok(hits.length > 0, `Expected hits for EN query "${query}"`)
    const top3 = hits.slice(0, 3)
    const found = top3.find(([g, k, id]) => g === expGame && k === expKind && id === expId)
    assert.ok(
      found,
      `Expected ${expGame}/${expKind}/${expId} in top 3 for "${query}", got: ${JSON.stringify(top3)}`,
    )
    if (expAlias) {
      assert.equal(found[5], expAlias, `Expected matched alias "${expAlias}" for "${query}"`)
    }
  }

  const zhCases = [
    [[ck3Zh], '查理曼', 'ck3', 'character', '6392', '查理曼'],
    [[ck3Zh], '征服者威廉', 'ck3', 'character', '140', '征服者威廉'],
    [[ck3Zh], '萨拉丁', 'ck3', 'character', '226000', '萨拉丁'],
    [[ck3Zh], '成吉思汗', 'ck3', 'character', '125501', '成吉思汗'],
  ]
  for (const [shards, query, expGame, expKind, expId, expAlias] of zhCases) {
    const hits = querySearchShards(shards, query)
    assert.ok(hits.length > 0, `Expected hits for ZH query "${query}"`)
    const top1 = hits[0]
    assert.equal(top1[0], expGame, `Top hit game mismatch for "${query}": ${JSON.stringify(top1)}`)
    assert.equal(top1[1], expKind, `Top hit kind mismatch for "${query}": ${JSON.stringify(top1)}`)
    assert.equal(top1[2], expId, `Top hit id mismatch for "${query}": ${JSON.stringify(top1)}`)
    assert.equal(top1[5], expAlias, `Expected matched alias "${expAlias}" for "${query}"`)
  }
})
