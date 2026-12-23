// 全链路验收测试：验证四作总首页、EU5 独立路径与旧链接 301、双层瓦片、11 语、互链、Markdown、更新日志与 SEO
import assert from 'node:assert/strict'
import Pbf from 'pbf'
import { VectorTile } from '@mapbox/vector-tile'

const BASE = process.argv[2] || 'http://127.0.0.1:8791'
const REQ_TIMEOUT_MS = 30_000
const RETRY_CODES = new Set([
  'UND_ERR_RES_CONTENT_LENGTH_MISMATCH',
  'UND_ERR_BODY_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_SOCKET',
  'ECONNRESET',
  'ECONNABORTED',
  'ETIMEDOUT',
  'EPIPE',
  'EAI_AGAIN',
])

function isRetryableError(err) {
  if (!err) return false
  if (err.name === 'TimeoutError' || err.name === 'AbortError') return true
  if (err.code && RETRY_CODES.has(err.code)) return true
  if (err.cause) return isRetryableError(err.cause)
  return /fetch failed/i.test(String(err.message || ''))
}

async function request(path, opts = {}, mode = 'text') {
  const method = (opts.method || 'GET').toUpperCase()
  const maxAttempts = method === 'GET' || method === 'HEAD' ? 3 : 1
  let lastErr
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(`${BASE}${path}`, {
        ...opts,
        signal: opts.signal || AbortSignal.timeout(REQ_TIMEOUT_MS),
      })
      if (maxAttempts > 1 && attempt < maxAttempts && (res.status === 502 || res.status === 503 || res.status === 504)) {
        await res.arrayBuffer().catch(() => {})
        await new Promise(r => setTimeout(r, 1000 * attempt))
        continue
      }
      if (mode === 'buffer') {
        return { status: res.status, ok: res.ok, headers: res.headers, buf: await res.arrayBuffer() }
      }
      if (mode === 'json') {
        return { status: res.status, ok: res.ok, headers: res.headers, data: await res.json() }
      }
      return { status: res.status, ok: res.ok, headers: res.headers, text: await res.text() }
    } catch (err) {
      lastErr = err
      if (attempt < maxAttempts && isRetryableError(err)) {
        await new Promise(r => setTimeout(r, 1000 * attempt))
        continue
      }
      throw err
    }
  }
  throw lastErr
}

async function get(path, opts = {}) {
  return request(path, { redirect: 'manual', ...opts }, 'text')
}

const checks = [
  // 1. 根路径语言协商（zh / ja / default en）
  async () => {
    const r = await get('/', { headers: { 'Accept-Language': 'ja-JP,ja;q=0.9' } })
    assert.equal(r.status, 302)
    assert.equal(r.headers.get('location'), '/ja/')
  },
  // 2. 四作总首页（/{lang}/）：轻量无地图包，直连四作独立路径
  async () => {
    for (const lang of ['zh', 'en', 'fr', 'ja']) {
      const r = await get(`/${lang}/`)
      assert.equal(r.status, 200, `Hub home ${lang}`)
      assert.ok(r.text.includes('hub-home'), `hub-home class in ${lang}`)
      assert.ok(!r.text.includes('id="slot-map"'), `hub home should not load heavy EU5 map in ${lang}`)
      assert.ok(r.text.includes(`/${lang}/eu5/`), `eu5 nav in ${lang}`)
      assert.ok(r.text.includes(`/${lang}/eu4/`), `eu4 nav in ${lang}`)
      assert.ok(r.text.includes(`/${lang}/ck3/`), `ck3 nav in ${lang}`)
      assert.ok(r.text.includes(`/${lang}/v3/`), `v3 nav in ${lang}`)
    }
  },
  // 3. EU5 独立路径首页（/{lang}/eu5/）含地图预览、加载动画与预加载标签；旧无前缀路径 301 跳转
  async () => {
    for (const lang of ['zh', 'en', 'fr', 'ja']) {
      const r = await get(`/${lang}/eu5/`)
      assert.equal(r.status, 200, `EU5 home ${lang}`)
      assert.ok(r.text.includes('id="slot-map"'), `map slot in ${lang}`)
      assert.ok(r.text.includes('class="map-prog active"'), `map progress animation in ${lang}`)
      assert.ok(r.text.includes('class="spin-inline"'), `map spinner in ${lang}`)
      assert.ok(r.text.includes('tiles-ov/'), `overview tile prefetch in ${lang}`)
    }
    const r0 = await get('/en/eu5')
    assert.equal(r0.status, 301)
    assert.ok(r0.headers.get('location').endsWith('/en/eu5/'))

    const r1 = await get('/zh/location/paris')
    assert.equal(r1.status, 301)
    assert.ok(r1.headers.get('location').endsWith('/zh/eu5/location/paris'))

    const r2 = await get('/en/list/location')
    assert.equal(r2.status, 301)
    assert.ok(r2.headers.get('location').endsWith('/en/eu5/list/location'))

    const r3 = await get('/en/map/paris')
    assert.equal(r3.status, 301)
    assert.ok(r3.headers.get('location').endsWith('/en/eu5/map/paris'))
  },
  // 4. EU5 词条页（/{lang}/eu5/{kind}/{id}）+ 站内超链接指向 /eu5/ + 无原始括号脚本泄漏
  async () => {
    for (const lang of ['zh', 'en', 'fr', 'de', 'pl', 'ja', 'tr']) {
      const r = await get(`/${lang}/eu5/location/paris`)
      assert.equal(r.status, 200, `paris ${lang}`)
      assert.ok(!r.text.includes('[ShowLocationName'), `no raw tag in paris ${lang}`)
      assert.ok(!r.text.includes('#TOOLTIP:'), `no tooltip leak in paris ${lang}`)
      assert.ok(r.text.includes(`/${lang}/eu5/country/FRA`), `paris infobox links to /${lang}/eu5/country/FRA`)
      assert.ok(r.text.includes(`/${lang}/eu5/map/location/paris`), `paris map link uses /eu5/map/`)
      assert.ok(r.text.includes('class="edit-notice"'), `edit notice in paris ${lang}`)
    }
    const r2 = await get('/en/eu5/location/aabenraa')
    assert.equal(r2.status, 200)
    assert.ok(r2.text.includes('/en/eu5/country/DAN'), 'aabenraa should link to /en/eu5/country/DAN')
  },
  // 5. EU4 门户 + 省份 + 奇观 + 非中英回退提示
  async () => {
    const p = await get('/zh/eu4/')
    assert.equal(p.status, 200)
    assert.ok(p.text.includes('3833082096'))
    const prov = await get('/zh/eu4/province/183')
    assert.equal(prov.status, 200)
    assert.ok(prov.text.includes('/zh/eu4/province/') && prov.text.includes('class="edit-notice"'))
    const wonder = await get('/en/eu4/wonder/afaq_khoja_mausoleum')
    assert.equal(wonder.status, 200)
    assert.ok(wonder.text.includes('/en/eu4/province/739'))
    const fb = await get('/fr/eu4/province/183')
    assert.equal(fb.status, 200)
    assert.ok(fb.text.includes('class="lang-note"') && fb.text.includes('noindex'))
  },
  // 6. CK3 门户 + 霸权（hegemony）+ 多语种 + pt 回退提示
  async () => {
    const p = await get('/en/ck3/')
    assert.equal(p.status, 200)
    assert.ok(p.text.includes('3846107142'))
    assert.ok(p.text.includes('/en/ck3/list/hegemony') && p.text.includes('Hegemonies'), 'CK3 EN portal includes hegemony')
    const pZh = await get('/zh/ck3/')
    assert.equal(pZh.status, 200)
    assert.ok(pZh.text.includes('/zh/ck3/list/hegemony') && pZh.text.includes('霸权'), 'CK3 ZH portal includes hegemony')
    for (const lang of ['zh', 'en', 'fr', 'ru', 'ko']) {
      const r = await get(`/${lang}/ck3/county/c_roma`)
      assert.equal(r.status, 200, `ck3 c_roma ${lang}`)
      assert.ok(!r.text.includes('[GetTitleByKey') && r.text.includes('class="edit-notice"'))
    }
    for (const lang of ['zh', 'en', 'ja']) {
      const hl = await get(`/${lang}/ck3/list/hegemony`)
      assert.equal(hl.status, 200, `ck3 hegemony list ${lang}`)
      assert.ok(hl.text.includes(`/${lang}/ck3/hegemony/h_china`), `ck3 hegemony list links h_china in ${lang}`)
      const hc = await get(`/${lang}/ck3/hegemony/h_china`)
      assert.equal(hc.status, 200, `ck3 h_china ${lang}`)
      assert.ok(!hc.text.includes('[GetTitleByKey') && hc.text.includes('class="edit-notice"'))
    }
    const tx = await get('/zh/ck3/character/han_4057')
    assert.equal(tx.status, 200, 'ck3 han_4057 zh')
    assert.ok(tx.text.includes('/zh/ck3/hegemony/h_china'), 'han_4057 links to h_china hegemony')
    const fb = await get('/pt/ck3/county/c_roma')
    assert.equal(fb.status, 200)
    assert.ok(fb.text.includes('class="lang-note"'))
  },
  // 7. Victoria 3 门户 + 11 语 + 站内互链
  async () => {
    const p = await get('/zh/v3/')
    assert.equal(p.status, 200)
    assert.ok(p.text.includes('3845677160'))
    for (const lang of ['zh', 'en', 'de', 'es', 'tr', 'ja']) {
      const r = await get(`/${lang}/v3/monument/building_cristo_redentor`)
      assert.equal(r.status, 200, `v3 monument ${lang}`)
      assert.ok(!r.text.includes('[GetReligion') && r.text.includes('class="edit-notice"'))
    }
    const r2 = await get('/zh/v3/monument/building_cristo_redentor')
    assert.ok(r2.text.includes('/zh/v3/religion/catholic'))
  },
  // 8. 列表页 + Markdown API + 更新日志 + /_map/pick 全卡片 + 404
  async () => {
    for (const u of ['/zh/eu5/list/location', '/zh/eu4/list/province', '/en/ck3/list/kingdom', '/ja/v3/list/state']) {
      const r = await get(u)
      assert.equal(r.status, 200, `list ${u}`)
      assert.ok(r.text.includes('id="table-slot"'))
    }
    const eu5List = await get('/en/eu5/list/location')
    assert.ok(eu5List.text.includes('/en/eu5/location/'), 'EU5 SSR list links use /eu5/location/')
    const md = await get('/en/eu5/location/paris.md')
    assert.equal(md.status, 200)
    assert.ok(md.text.startsWith('# '))
    const mdLink = md.headers.get('link') || ''
    assert.ok(mdLink.startsWith('<https://lore.wangyufeng.org/en/eu5/location/paris>; rel="canonical", '), 'Markdown Link 头先给 canonical')
    assert.ok(mdLink.includes('rel="sitemap"') && mdLink.includes('rel="api-catalog"'), 'Markdown Link 头带路标')
    const cl = await get('/zh/changelog')
    assert.equal(cl.status, 200)
    assert.ok(cl.text.includes('3830305546') && cl.text.includes('3833082096') && cl.text.includes('3846107142') && cl.text.includes('3845677160'))
    const clv = await get('/en/changelog/2026-11-26-ancient-cities')
    assert.equal(clv.status, 200)
    assert.ok(clv.text.includes('/en/eu5/location/'), 'EU5 changelog links updated to /eu5/location/')
    // 测试低缩放点选接口（巴黎坐标 lon=2.35, lat=48.86）
    const u = (2.3 + 180) / 360
    const v = (1 - Math.asinh(Math.tan(49.0 * Math.PI / 180)) / Math.PI) / 2
    const pick = await request(`/en/_map/pick?x=${Math.floor(u * 2 ** 24)}&y=${Math.floor(v * 2 ** 24)}`, {}, 'json')
    assert.equal(pick.status, 200, 'map pick Paris')
    const pj = pick.data
    assert.equal(pj.id, 'paris')
    assert.ok(Number.isInteger(pj.idx), 'pick returns cell idx')
    assert.ok(pj.html.includes('/en/eu5/location/paris') && pj.html.includes('/en/eu5/country/FRA'), 'pick returns full multi-card html')
    // 按地块编号取卡片（放大后点地块、直达链接）：带回序号与坐标，未知编号 204，非法编号 400
    const byId = await request('/zh/_map/pick?id=xianghe', {}, 'json')
    assert.equal(byId.status, 200, 'pick by id')
    const bj = byId.data
    assert.ok(Number.isInteger(bj.idx) && Math.abs(bj.ll[0] - 117) < 1 && Math.abs(bj.ll[1] - 39.8) < 1, 'pick by id returns idx and coordinates')
    assert.ok(bj.html.includes('/zh/eu5/location/xianghe') && bj.html.includes('/zh/eu5/country/'), 'pick by id returns full multi-card html')
    assert.equal((await request('/zh/_map/pick?id=no_such_location_xyz')).status, 204)
    assert.equal((await request(`/zh/_map/pick?id=${encodeURIComponent('<x>')}`)).status, 400)
    // 五大湖海域地块挖出湖面后可点选（原先被陆地压成碎条，点不到）
    const lake = await request('/en/_map/pick?id=georgian_bay')
    assert.equal(lake.status, 200, 'Great Lakes sea location present')
    const nf = await get('/zh/ck3/county/does_not_exist_xyz')
    assert.equal(nf.status, 404)
    // 无语言段 / 大小写不规范 / 语言变体路径按浏览器语言补全，不再 404
    const fr = { headers: { 'Accept-Language': 'fr-FR,fr;q=0.9' } }
    for (const [from, to] of [['/v3/', '/fr/v3/'], ['/v3', '/fr/v3/'], ['/ck3/county/c_paris', '/fr/ck3/county/c_paris'], ['/victoria3/', '/fr/v3/'], ['/location/paris', '/fr/eu5/location/paris'], ['/changelog', '/fr/changelog']]) {
      const r = await get(from, fr)
      assert.equal(r.status, 302, `${from} negotiated redirect`)
      assert.ok(r.headers.get('location').endsWith(to), `${from} -> ${to} (got ${r.headers.get('location')})`)
    }
    for (const [from, to] of [['/EN/v3/', '/en/v3/'], ['/zh-CN/ck3/', '/zh/ck3/'], ['/pt-BR/v3/', '/pt/v3/']]) {
      const r = await get(from)
      assert.equal(r.status, 301, `${from} canonical redirect`)
      assert.ok(r.headers.get('location').endsWith(to), `${from} -> ${to} (got ${r.headers.get('location')})`)
    }
    assert.equal((await get('/no_such_top_xyz/')).status, 404)
  },
  // 9. 双层瓦片（tiles-ov / tiles-cul / tiles-rel / tiles z3..6）+ 精简元数据 + 搜索分片
  async () => {
    const eu5 = await get('/en/eu5/')
    const dataPrefix = eu5.text.match(/data-data="([^"]+)"/)?.[1]
    assert.ok(dataPrefix, 'data-data attribute present')
    for (const rel of ['tiles-ov/1/1/0.pbf', 'tiles-cul/1/1/0.pbf', 'tiles-rel/1/1/0.pbf', 'tiles/3/4/2.pbf', 'tiles/6/32/22.pbf']) {
      const r = await request(`${dataPrefix}/${rel}`, {}, 'buffer')
      assert.equal(r.status, 200, `tile ${rel}`)
      assert.ok(r.buf.byteLength > 0, `non-empty tile ${rel}`)
    }
    // 国家融合多边形里不能有来回走两遍的长边（零宽细缝会被国界描成横穿内陆的长直线）
    for (const z of [1, 2]) {
      let worst = 0
      for (let x = 0; x < 2 ** z; x++) for (let y = 0; y < 2 ** z; y++) {
        const r = await request(`${dataPrefix}/tiles-ov/${z}/${x}/${y}.pbf`, {}, 'buffer')
        const buf = r.ok ? r.buf : new ArrayBuffer(0)
        if (!buf.byteLength) continue
        const L = new VectorTile(new Pbf(new Uint8Array(buf))).layers.regions
        for (let k = 0; L && k < L.length; k++) {
          const f = L.feature(k)
          if (!(f.properties.o >= 0)) continue
          const seen = new Set()
          for (const ring of f.loadGeometry()) for (let j = 1; j < ring.length; j++) {
            const a = `${ring[j - 1].x},${ring[j - 1].y}`, b = `${ring[j].x},${ring[j].y}`
            const key = a < b ? `${a}|${b}` : `${b}|${a}`
            if (seen.has(key)) worst = Math.max(worst, Math.hypot(ring[j].x - ring[j - 1].x, ring[j].y - ring[j - 1].y))
            seen.add(key)
          }
        }
      }
      assert.ok(worst <= 16, `tiles-ov z${z} longest doubled border edge ${worst.toFixed(1)} > 16`)
    }
    for (const rel of ['labels.en.json', 'labels.zh.json', 'map-meta-en.json', 'map-meta-zh.json', 'idx-loc-en.json', 'idx-loc-zh.json']) {
      const r = await request(`${dataPrefix}/${rel}`, {}, 'json')
      assert.equal(r.status, 200, `data ${rel}`)
      assert.ok(r.data, `valid json ${rel}`)
    }
    let total = 0
    for (const g of ['eu5', 'eu4', 'ck3', 'v3']) {
      const s = await request(`${dataPrefix}/search/${g}/zh.json`, {}, 'json')
      assert.equal(s.status, 200, `search shard ${g}`)
      const j = s.data
      assert.ok(j.kinds.length > 0 && j.rows.length > 0)
      total += j.rows.length
    }
    // 总数随 Mod 发版变化：与本次构建的 manifest 对齐，并设一个不应跌破的下限
    const man = (await request(`${dataPrefix}/manifest.json`, {}, 'json')).data
    assert.equal(total, man.total, 'search rows match manifest total')
    assert.ok(total >= 66907, `entry total should not shrink (got ${total})`)
  },
  // 10. SEO 元数据、规范链接、站点地图与密钥文件
  async () => {
    const eu5 = await get('/en/eu5/')
    assert.ok(eu5.text.includes('<link rel="canonical" href="https://lore.wangyufeng.org/en/eu5/" />'), 'eu5 canonical')
    assert.ok(eu5.text.includes('hreflang="x-default" href="https://lore.wangyufeng.org/en/eu5/"'), 'eu5 x-default')
    const hub = await get('/zh/')
    assert.ok(hub.text.includes('<link rel="canonical" href="https://lore.wangyufeng.org/zh/" />'), 'hub canonical')
    assert.ok(!hub.text.includes('eu5.wangyufeng.org'))
    const art = await get('/en/eu5/location/paris')
    assert.ok(art.text.includes('<link rel="canonical" href="https://lore.wangyufeng.org/en/eu5/location/paris" />'))
    const gsc = await get('/google15ad93c234bbfd76.html')
    assert.equal(gsc.status, 200)
    for (const staticPath of ['/robots.txt', '/sitemap.xml', '/llms.txt']) {
      const r = await get(staticPath)
      assert.equal(r.status, 200, staticPath)
      assert.ok(r.text.includes('https://lore.wangyufeng.org/'))
      assert.ok(!r.text.includes('eu5.wangyufeng.org'))
    }
    const llms = await get('/llms.txt')
    assert.ok(llms.text.includes('/en/eu5/location/paris'), 'llms.txt uses /eu5/ paths')
    // AI 友好度与缓存头校验：robots 放行 AI 爬虫与 .md、Accept: text/markdown 内容协商、ETag 304 与 301 缓存
    const robots = await get('/robots.txt')
    assert.ok(!robots.text.includes('GPTBot') && !robots.text.includes('ClaudeBot') && !robots.text.includes('*.md'), 'robots.txt welcomes AI crawlers & .md')
    const mdNeg = await get('/en/eu5/location/paris', { headers: { Accept: 'text/markdown' } })
    assert.equal(mdNeg.status, 200)
    assert.ok((mdNeg.headers.get('content-type') || '').includes('text/markdown'), 'Accept: text/markdown returns markdown')
    assert.ok(Number(mdNeg.headers.get('x-markdown-tokens')) > 10, 'x-markdown-tokens header present')
    assert.ok((mdNeg.headers.get('vary') || '').toLowerCase().includes('accept'), 'Vary: Accept present')
    const hubMd = await get('/en/', { headers: { Accept: 'text/markdown' } })
    assert.equal(hubMd.status, 200)
    assert.ok((hubMd.headers.get('content-type') || '').includes('text/markdown') && hubMd.text.includes('Europa Universalis V'))
    // 线上 HTML 经过 Cloudflare 边缘后 ETag 头会被去掉（关掉 JS 检测、HTTPS 改写、邮箱混淆、替换不安全 JS 库、RUM 后仍然如此），
    // Markdown / JSON 的同一个构建 ETag 正常保留；所以只在本地强制 HTML 带 ETag，线上用 Markdown 的 ETag 验证 HTML 的 304 回访
    const live = /^https:/.test(BASE)
    const etag = art.headers.get('etag') || (live ? mdNeg.headers.get('etag') : null)
    assert.ok(etag, 'ETag present on article')
    const r304 = await get('/en/eu5/location/paris', { headers: { 'If-None-Match': etag } })
    assert.equal(r304.status, 304, 'If-None-Match returns 304')
    const r301 = await get('/en/location/paris')
    assert.equal(r301.status, 301)
    // 线上旧链接由 Cloudflare 跳转规则在边缘直接 301（不进 Worker，不带 Cache-Control，浏览器按永久跳转默认缓存）；本地走 Worker，须带缓存头
    const rcc = r301.headers.get('cache-control')
    assert.ok(rcc ? rcc.includes('max-age=86400') : live, '301 redirects carry Cache-Control')
    // SEO & 抓取预算回归校验：精简高点击率标题、changelog 详情与非中英页 noindex、map 深链与内部接口不入索引
    const hubEn = await get('/en/')
    assert.ok(/<title>[^<]*EU5[^<]*CK3[^<]*<\/title>/.test(hubEn.text), 'EN hub title includes game keywords')
    assert.ok(/<title>[^<]*欧陆风云5[^<]*<\/title>/.test(hub.text), 'ZH hub title includes game keywords')
    assert.ok(/<title>Paris — History &amp; Lore \(EU5\) \| H2O Wiki<\/title>/.test(art.text), 'EN article title concise & high-CTR')
    assert.ok(art.text.includes('"mainEntityOfPage"') && art.text.includes('"publisher"'), 'Article JSON-LD has mainEntityOfPage & publisher')
    assert.ok(art.text.includes('rel="nofollow" href="/en/eu5/map/'), 'Map view link carries rel=nofollow')
    const clKoIdx = await get('/ko/changelog')
    assert.ok(clKoIdx.text.includes('noindex, follow') && clKoIdx.text.includes('canonical" href="https://lore.wangyufeng.org/en/changelog"'), 'Non-EN/ZH changelog index noindex + canonical to /en/changelog')
    const clDetail = await get('/zh/changelog/2026-11-26-ancient-cities')
    assert.ok(clDetail.text.includes('noindex, follow'), 'Changelog detail page is noindex, follow')
    const mapDeep = await get('/en/eu5/map/paris')
    assert.ok(mapDeep.text.includes('noindex, follow'), 'EU5 map deep link is noindex, follow')
    const fragRes = await get('/en/eu5/location/paris?frag=1')
    assert.equal(fragRes.headers.get('x-robots-tag'), 'noindex', 'frag=1 carries X-Robots-Tag: noindex')
    const pickHdr = await get('/en/_map/pick?id=paris')
    assert.equal(pickHdr.headers.get('x-robots-tag'), 'noindex', '_map/pick carries X-Robots-Tag: noindex')
    const homeSm = await get('/sitemaps/home.xml')
    assert.ok(homeSm.text.includes('/en/changelog</loc>') && !homeSm.text.includes('/changelog/expanded-') && !homeSm.text.includes('/ko/changelog'), 'home.xml excludes diff details and non-EN/ZH changelogs')
    assert.ok(robots.text.includes('Disallow: /_api/') && robots.text.includes('Disallow: /*/_map/'), 'robots.txt disallows internal APIs')
  },
  // 11. 玩家自助编辑 UI、致谢提示与 /_api/edit-config + 表单校验回归
  async () => {
    const zhArt = await get('/zh/ck3/county/c_roma')
    assert.equal(zhArt.status, 200)
    assert.ok(zhArt.text.includes('data-open-edit'), 'ZH article has self-service edit button')
    assert.ok(zhArt.text.includes('id="entry-edit-data"'), 'ZH article embeds entry-edit-data JSON')
    const editJsonMatch = zhArt.text.match(/<script type="application\/json" id="entry-edit-data">(.*?)<\/script>/s)
    assert.ok(editJsonMatch && editJsonMatch[1].length < 350 && !editJsonMatch[1].includes('"text":'), 'entry-edit-data omits duplicate text to save bandwidth')
    assert.ok(zhArt.text.includes('art-head') && zhArt.text.includes('edit-cta') && zhArt.text.includes('data-copy-link'), 'ZH article has top lively edit CTA and copy-link button')
    assert.ok(zhArt.text.includes('AI Agent') && zhArt.text.includes('站主审核') && zhArt.text.includes('致谢'), 'ZH edit notice highlights AI Agent, owner review, and credits')

    const enArt = await get('/en/eu5/location/paris')
    assert.equal(enArt.status, 200)
    assert.ok(enArt.text.includes('edit-cta') && enArt.text.includes('AI Agent') && enArt.text.includes('credit'), 'EN edit notice highlights CTA, AI Agent, and credits')

    const pick = await request('/zh/_map/pick?id=paris', {}, 'json')
    assert.equal(pick.status, 200)
    const pj = pick.data
    assert.ok(pj.html.includes('/zh/eu5/location/paris#edit') && pj.html.includes('id="pick-edit-data"') && pj.html.includes('data-open-edit="pick"'), 'Map pick card supports in-place edit and #edit fallback')

    const cfg = await get('/_api/edit-config')
    assert.equal(cfg.status, 200)
    const cj = JSON.parse(cfg.text)
    assert.equal(cj.ok, true)
    assert.equal(cj.github_repo, 'wangyufeng0615/paradox-lore')

    // Public credit enabled without display name must return 400 (no side effects in D1/GitHub)
    const badCredit = await request('/_api/suggestions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        game: 'ck3', kind: 'county', entry_id: 'c_roma', lang: 'zh',
        category: 'correction', suggested_text: '测试校验文本，不会真正写入',
        credit_consent: true, credit_name: '', credit_platform: 'workshop',
      }),
    })
    assert.equal(badCredit.status, 400, 'Missing credit display name rejected with 400')
  },
]

let ok = 0
for (let i = 0; i < checks.length; i++) {
  await checks[i]()
  ok++
  console.log(`PASS [${ok}/${checks.length}]`)
}
console.log('ALL VERIFICATION CHECKS PASSED!')
