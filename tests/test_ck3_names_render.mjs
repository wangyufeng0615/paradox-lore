import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
const DATA = path.join(ROOT, 'web', 'public', 'data')

test('CK3 character shards, search index, and changelogs expose full names without regressions', () => {
  const idx = JSON.parse(fs.readFileSync(path.join(DATA, 'idx-ck3.json'), 'utf8'))
  const byId = new Map(idx.character.map((r) => [r[0], { en: r[1], zh: r[2] }]))

  assert.equal(byId.get('han_7057')?.zh, '蔡挺')
  assert.equal(byId.get('han_6870')?.zh, '折克行')
  assert.equal(byId.get('japanese_tomo_4')?.zh, '伴善男')
  assert.equal(byId.get('japanese_abe_11')?.zh, '安倍晴明')
  assert.equal(byId.get('1282')?.en, 'Otto Ludolfing')
  assert.equal(byId.get('1282')?.zh, '奥托·卢多尔夫')
  assert.equal(byId.get('212513')?.en, 'Friedrich von Hohenstaufen')
  assert.equal(byId.get('204540')?.en, 'William Marshal')

  const searchZh = JSON.parse(fs.readFileSync(path.join(DATA, 'search', 'zh.json'), 'utf8'))
  const searchEn = JSON.parse(fs.readFileSync(path.join(DATA, 'search', 'en.json'), 'utf8'))
  const zhJson = JSON.stringify(searchZh)
  const enJson = JSON.stringify(searchEn)
  assert.ok(zhJson.includes('蔡挺'), 'zh search index missing 蔡挺')
  assert.ok(zhJson.includes('伴善男'), 'zh search index missing 伴善男')
  assert.ok(zhJson.includes('奥托·卢多尔夫'), 'zh search index missing 奥托·卢多尔夫')
  assert.ok(enJson.includes('Otto Ludolfing'), 'en search index missing Otto Ludolfing')
  assert.ok(enJson.includes('William Marshal'), 'en search index missing William Marshal')

  const clDir = path.join(DATA, 'changelog')
  const clZh = fs.readdirSync(clDir).filter((f) => /^ck3-1\.15\.0\.zh(\.\d+)?\.html$/.test(f)).map((f) => fs.readFileSync(path.join(clDir, f), 'utf8')).join('')
  const clEn = fs.readdirSync(clDir).filter((f) => /^ck3-1\.15\.0\.en(\.\d+)?\.html$/.test(f)).map((f) => fs.readFileSync(path.join(clDir, f), 'utf8')).join('')
  assert.ok(clZh.includes('href="/zh/ck3/character/han_7057">蔡挺</a>'))
  assert.ok(clZh.includes('href="/zh/ck3/character/japanese_tomo_4">伴善男</a>'))
  assert.ok(clEn.includes('href="/en/ck3/character/1282">Otto Ludolfing</a>'))

  const eu5 = JSON.parse(fs.readFileSync(path.join(DATA, 'index.json'), 'utf8'))
  const v3 = JSON.parse(fs.readFileSync(path.join(DATA, 'idx-v3.json'), 'utf8'))
  assert.ok(eu5.chars.length > 8000)
  assert.ok(v3.character.length > 1800)
})
