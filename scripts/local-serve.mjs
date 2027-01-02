// 用法：node scripts/local-serve.mjs "$PWD" 8791（先 npm run build）
import http from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { join, extname } from 'node:path'
import { brotliDecompressSync } from 'node:zlib'

const ROOT = process.argv[2], PORT = Number(process.argv[3] || 8787)
globalThis.caches = { default: { match: async () => undefined, put: async () => {} } }
const worker = (await import(join(ROOT, 'worker/index.js'))).default
const TYPES = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain', '.svg': 'image/svg+xml', '.ico': 'image/vnd.microsoft.icon', '.jpg': 'image/jpeg', '.br': 'application/octet-stream', '.gz': 'application/octet-stream', '.pbf': 'application/x-protobuf' }
const LANG_PATH = /^\/(zh|en|fr|de|es|pt|pl|ru|tr|ja|ko)(\/|$)/

async function file(p) {
  let f = join(ROOT, 'dist', decodeURIComponent(p))
  try {
    if ((await stat(f)).isDirectory()) f = join(f, 'index.html')
    return new Response(await readFile(f), { headers: { 'Content-Type': TYPES[extname(f)] || 'application/octet-stream' } })
  } catch { return null }
}
const env = {
  ASSETS: { fetch: async (req) => (await file(new URL(typeof req === 'string' ? req : req.url).pathname)) || new Response('Not Found', { status: 404 }) },
  DB: { prepare: () => ({ bind() { return this }, all: async () => ({ results: [] }), first: async () => null, run: async () => ({ meta: { changes: 0 } }) }) },
}

http.createServer(async (req, res) => {
  const url = `http://localhost:${PORT}${req.url}`
  const p = new URL(url).pathname
  let r = (req.method === 'GET' && !LANG_PATH.test(p) && p !== '/' && !p.startsWith('/_api/') && !p.endsWith('.br') && !p.endsWith('.gz') && !p.includes('/tiles') && !p.includes('/search/') && !p.includes('/names/') && !p.includes('/tbl/') && !p.includes('/fixes/')) ? await file(p) : null
  if (!r) {
    const chunks = []
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      for await (const c of req) chunks.push(c)
    }
    const init = { method: req.method, headers: req.headers }
    if (chunks.length) init.body = Buffer.concat(chunks)
    r = await worker.fetch(new Request(url, init), env, { waitUntil() {} })
  }
  const h = Object.fromEntries(r.headers); delete h['content-security-policy']; delete h['strict-transport-security']
  let buf = Buffer.from(await r.arrayBuffer())
  if (h['content-encoding'] === 'br' && !/\bbr\b/.test(req.headers['accept-encoding'] || '')) {
    buf = brotliDecompressSync(buf)
    delete h['content-encoding']
  }
  res.writeHead(r.status, h); res.end(buf)
}).listen(PORT, () => console.log('listening', PORT))
