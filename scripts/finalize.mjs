// vite build 之后的收尾：
//  1. 数据目录按内容哈希放进 /data/<id>/，文件可永久缓存
//  2. index.html 改名 shell.html
//  3. 写 _headers
//  4. 写 worker/build-info.js（数据路径、分片配置、四作统计与内联地图首屏）
//  5. 大 JSON 文件（map-meta, labels.*, idx-loc-*, search/*, names/*, tbl/*）与低缩放瓦片预压为最高档 Brotli-11；
//     z=6 瓦片保留 .gz 供 Worker DecompressionStream('gzip') 零开销点选
//  6. 检查 Workers 静态资源限制：文件数 ≤ 20000，单文件 ≤ 25 MiB
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, renameSync, mkdirSync, writeFileSync, statSync, unlinkSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { brotliCompressSync, gzipSync, constants } from 'node:zlib'
import { buildSync } from 'esbuild'

const DIST = new URL('../dist/', import.meta.url).pathname
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]))

const dataDir = join(DIST, 'data')
const files = walk(dataDir).sort()
const h = createHash('sha1')
h.update(readFileSync(new URL('./finalize.mjs', import.meta.url)))
for (const f of files) { h.update(f.slice(dataDir.length)); h.update(readFileSync(f)) }
const dataId = h.copy().digest('hex').slice(0, 10)

const template = readFileSync(join(DIST, 'index.html'), 'utf8')
const app = template.match(/<script type="module"[^>]* src="(\/assets\/[^"<>]+)"[^>]*><\/script>/)
const sheet = template.match(/<link rel="stylesheet"[^>]* href="(\/assets\/[^"<>]+)"[^>]*>/)
if (!app || !sheet) throw new Error('Missing Vite entry script or stylesheet')
const css = readFileSync(join(DIST, sheet[1]), 'utf8').trim()
const startup = buildSync({
  entryPoints: [new URL('../web/src/map-start.js', import.meta.url).pathname],
  bundle: true, write: false, minify: true, format: 'iife', target: 'es2020',
}).outputFiles[0].text.trim()
if (/<\/script/i.test(startup) || /<\/style/i.test(css)) throw new Error('Unsafe inline map asset')

const assetFiles = readdirSync(join(DIST, 'assets'))
const preloads = assetFiles.filter((f) => /^(map|maplibre)-.*\.js$/.test(f)).sort().map((f) => `/assets/${f}`)
const mapCss = assetFiles.find((f) => /^maplibre-.*\.css$/.test(f))
const map = {
  app: app[1], appTag: app[0], sheetTag: sheet[0], css, startup, preloads, mapCss: mapCss ? `/assets/${mapCss}` : '',
  integrity: createHash('sha256').update(startup).digest('base64'),
  image: readFileSync(join(dataDir, 'overview.webp')).toString('base64'),
}

h.update(template).update(startup).update(readFileSync(new URL('../worker/index.js', import.meta.url)))
const id = h.digest('hex').slice(0, 10)
const tmp = join(DIST, `data-${dataId}`)
renameSync(dataDir, tmp)
mkdirSync(dataDir)
const dataPath = join(dataDir, dataId)
renameSync(tmp, dataPath)
renameSync(join(DIST, 'index.html'), join(DIST, 'shell.html'))

// 清理仅用于构建期、浏览器与 Worker 均不读取的原始大索引文件
for (const dead of ['index.json', 'idx-rest.json', 'idx-eu4.json', 'idx-ck3.json', 'idx-v3.json', 'idx-map.json', 'labels.json']) {
  const fp = join(dataPath, dead)
  if (existsSync(fp)) unlinkSync(fp)
}

// 按游戏拆分 search/<lang>.json -> search/<game>/<lang>.json
const searchDir = join(dataPath, 'search')
if (existsSync(searchDir)) {
  for (const fn of readdirSync(searchDir)) {
    if (!fn.endsWith('.json')) continue
    const lang = fn.slice(0, -5)
    const raw = JSON.parse(readFileSync(join(searchDir, fn), 'utf8'))
    const byGame = new Map(raw.games.map((g) => [g, { kinds: [], kindMap: new Map(), rows: [] }]))
    for (const r of raw.rows) {
      const g = raw.games[r[0]]
      const bucket = byGame.get(g)
      const kName = raw.kinds[r[1]]
      let ki = bucket.kindMap.get(kName)
      if (ki == null) { ki = bucket.kinds.length; bucket.kindMap.set(kName, ki); bucket.kinds.push(kName) }
      bucket.rows.push(r[4] ? [ki, r[2], r[3], r[4]] : [ki, r[2], r[3]])
    }
    for (const [g, b] of byGame) {
      const dir = join(searchDir, g)
      mkdirSync(dir, { recursive: true })
      writeFileSync(join(dir, `${lang}.json`), JSON.stringify({ kinds: b.kinds, rows: b.rows }))
    }
    unlinkSync(join(searchDir, fn))
  }
}

const CSP = "default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://cloudflareinsights.com; worker-src 'self' blob:; child-src blob:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'; upgrade-insecure-requests"
writeFileSync(join(DIST, '_headers'), `/*
  Content-Security-Policy: ${CSP}
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()
  Cross-Origin-Opener-Policy: same-origin
  X-Frame-Options: DENY
/assets/*
  Cache-Control: public, max-age=31536000, immutable
/fonts/*
  Cache-Control: public, max-age=31536000, immutable
/data/*
  Cache-Control: public, max-age=31536000, immutable
  Access-Control-Allow-Origin: *
/glyphs/*
  Cache-Control: public, max-age=2592000
/sitemaps/*
  Cache-Control: public, max-age=86400, stale-while-revalidate=604800
/favicon.ico
  Cache-Control: public, max-age=2592000, s-maxage=31536000
/favicon.svg
  Cache-Control: public, max-age=2592000, s-maxage=31536000
/robots.txt
  Content-Type: text/plain; charset=utf-8
  Cache-Control: public, max-age=3600, s-maxage=86400
/llms.txt
  Content-Type: text/plain; charset=utf-8
  Cache-Control: public, max-age=3600, s-maxage=86400
/shell.html
  X-Robots-Tag: noindex
  Cache-Control: no-cache
`)

const manifest = JSON.parse(readFileSync(join(dataPath, 'manifest.json'), 'utf8'))

function packAbsFile(f, quality, brOnly = false) {
  const raw = readFileSync(f)
  if (!raw.length) return [0, 0]
  const br = brotliCompressSync(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: quality, [constants.BROTLI_PARAM_LGWIN]: 24, [constants.BROTLI_PARAM_SIZE_HINT]: raw.length } })
  writeFileSync(`${f}.br`, br)
  if (!brOnly) writeFileSync(`${f}.gz`, gzipSync(raw, { level: 9 }))
  unlinkSync(f)
  return [raw.length, br.length]
}

const PACK = ['map-meta-en.json', 'map-meta-zh.json', 'labels.en.json', 'labels.zh.json', 'idx-loc-en.json', 'idx-loc-zh.json']
for (const name of PACK) {
  const full = join(dataPath, name)
  if (!existsSync(full)) continue
  const [raw, br] = packAbsFile(full, 11, false)
  console.log(`  ${name} ${(raw / 1024).toFixed(1)} KB -> br ${(br / 1024).toFixed(1)} KB`)
}

// 预压跨游戏检索索引、译名表与单类目表分片
let sRaw = 0, sBr = 0, sCnt = 0
for (const f of walk(dataPath)) {
  const rel = f.slice(dataPath.length + 1)
  if ((rel.startsWith('search/') || rel.startsWith('names/') || rel.startsWith('tbl/')) && rel.endsWith('.json')) {
    const q = rel.startsWith('tbl/') ? 10 : 9
    const [r, b] = packAbsFile(f, q, true)
    sRaw += r; sBr += b; sCnt++
  }
}
console.log(`  search+names+tbl (${sCnt} files) ${(sRaw / 1e6).toFixed(2)} MB -> br ${(sBr / 1e6).toFixed(2)} MB`)

// 预压矢量瓦片：
//  - tiles-ov / tiles-cul / tiles-rel (z0..2) 与 tiles/{3,4,5} -> Brotli-11（-25%~30% 传输体积）
//  - tiles/6 -> gzip-9（供 Worker map-pick.js DecompressionStream('gzip') 点选与浏览器复用）
let tBrRaw = 0, tBrOut = 0, tBrCnt = 0
let tGzRaw = 0, tGzOut = 0, tGzCnt = 0
for (const f of walk(dataPath)) {
  const rel = f.slice(dataPath.length + 1)
  if (!rel.endsWith('.pbf')) continue
  if (rel.startsWith('tiles-ov/') || rel.startsWith('tiles-cul/') || rel.startsWith('tiles-rel/') || /^tiles\/[0-5]\//.test(rel)) {
    const [r, b] = packAbsFile(f, 11, true)
    tBrRaw += r; tBrOut += b; tBrCnt++
  } else if (rel.startsWith('tiles/6/')) {
    const raw = readFileSync(f)
    if (raw.length) {
      const gz = gzipSync(raw, { level: 9 })
      writeFileSync(`${f}.gz`, gz)
      tGzRaw += raw.length; tGzOut += gz.length; tGzCnt++
    }
    unlinkSync(f)
  }
}
console.log(`  tiles br11 (${tBrCnt} files) ${(tBrRaw / 1e6).toFixed(2)} MB -> ${(tBrOut / 1e6).toFixed(2)} MB | z6 gz (${tGzCnt} files) ${(tGzRaw / 1e6).toFixed(2)} MB -> ${(tGzOut / 1e6).toFixed(2)} MB`)

const glyphFiles = walk(join(DIST, 'glyphs')).filter((f) => f.endsWith('.pbf'))
let gRaw = 0, gBr = 0
for (const f of glyphFiles) {
  const [r, b] = packAbsFile(f, 11, true)
  gRaw += r; gBr += b
}
console.log(`  glyphs (${glyphFiles.length} files, br-only) ${(gRaw / 1e6).toFixed(2)} MB -> br ${(gBr / 1e6).toFixed(2)} MB`)

const keyPath = new URL('../.indexnow-key', import.meta.url).pathname
if (existsSync(keyPath)) {
  const k = readFileSync(keyPath, 'utf8').trim()
  if (/^[0-9a-f]{32}$/i.test(k)) writeFileSync(join(DIST, `${k}.txt`), k)
}

writeFileSync(
  new URL('../worker/build-info.js', import.meta.url),
  `// 由 scripts/finalize.mjs 生成，勿手改\nexport const BUILD = ${JSON.stringify({
    id, data: `/data/${dataId}`,
    games: manifest.games,
    total: manifest.total,
    metaShards: manifest.metaShards,
    txShards: manifest.txShards,
    kinds: manifest.games.eu5.counts,
    packed: PACK,
    map,
  }, null, 2)}\n`,
)

const all = walk(DIST)
const big = all.map((f) => [f, statSync(f).size]).sort((a, b) => b[1] - a[1])
console.log(`build ${id}: ${all.length} files, largest ${big[0][0].slice(DIST.length)} ${(big[0][1] / 1048576).toFixed(2)} MiB`)
if (all.length > 20000) throw new Error(`超过 Workers 静态资源 20000 个文件上限 (${all.length})`)
if (big[0][1] > 25 * 1048576) throw new Error(`有文件超过 25 MiB (${big[0][0]})`)
