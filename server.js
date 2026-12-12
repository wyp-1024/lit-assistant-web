import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { existsSync, readFileSync } from 'node:fs'
import { extname } from 'node:path'
import { extract, AppError, MAX_INPUT_CHARS } from './lib/extract.js'

function loadDotEnv() {
  if (!existsSync('.env')) return
  const raw = readFileSync('.env', 'utf8')
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const index = trimmed.indexOf('=')
    if (index <= 0) continue
    const key = trimmed.slice(0, index).trim()
    let value = trimmed.slice(index + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    if (!process.env[key]) process.env[key] = value
  }
}

loadDotEnv()

const PORT = Number(process.env.PORT || 3000)
const MAX_BODY_BYTES = 120000
const RATE_LIMIT = 8
const RATE_WINDOW_MS = 60_000

const staticFiles = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/favicon.svg', ['favicon.svg', 'image/svg+xml; charset=utf-8']],
])

const rateBuckets = new Map()

function clientIp(req) {
  const forwarded = req.headers['x-forwarded-for']
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim()
  }
  return req.socket.remoteAddress || 'unknown'
}

function checkRateLimit(ip) {
  const now = Date.now()
  const current = rateBuckets.get(ip)
  if (!current || now - current.startedAt > RATE_WINDOW_MS) {
    rateBuckets.set(ip, { count: 1, startedAt: now })
    return true
  }
  current.count += 1
  return current.count <= RATE_LIMIT
}

function securityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; style-src 'self'; script-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'",
  )
}

function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(payload))
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let total = 0
    let tooLarge = false
    const chunks = []

    req.on('data', (chunk) => {
      total += chunk.length
      if (total > MAX_BODY_BYTES) {
        tooLarge = true
        chunks.length = 0
        return
      }
      if (!tooLarge) chunks.push(chunk)
    })
    req.on('end', () => {
      if (tooLarge) {
        reject(new AppError(413, 'body-too-large', '请求内容过大。'))
        return
      }
      try {
        const raw = Buffer.concat(chunks).toString('utf8')
        resolve(raw.length === 0 ? {} : JSON.parse(raw))
      } catch {
        reject(new AppError(400, 'invalid-json', '请求体不是合法 JSON。'))
      }
    })
    req.on('error', reject)
  })
}

async function handleApi(req, res, pathname) {
  if (pathname !== '/api/extract') return false

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    sendJson(res, 405, {
      ok: false,
      error: { code: 'method-not-allowed', message: '仅支持 POST 请求。' },
    })
    return true
  }

  const contentType = String(req.headers['content-type'] || '')
  if (!contentType.toLowerCase().includes('application/json')) {
    sendJson(res, 415, {
      ok: false,
      error: { code: 'unsupported-media-type', message: '请求必须使用 application/json。' },
    })
    return true
  }

  if (!checkRateLimit(clientIp(req))) {
    sendJson(res, 429, {
      ok: false,
      error: { code: 'rate-limited', message: '请求过于频繁，请稍后再试。' },
    })
    return true
  }

  try {
    const body = await readJson(req)
    const text = typeof body.text === 'string' ? body.text : ''
    const result = await extract(text)
    sendJson(res, 200, {
      ok: true,
      data: result.data,
      model: result.model,
      usage: result.usage,
    })
  } catch (error) {
    if (error instanceof AppError) {
      sendJson(res, error.status, {
        ok: false,
        error: { code: error.code, message: error.message },
      })
      return true
    }
    console.error('[lit-assistant] server error:', error)
    sendJson(res, 500, {
      ok: false,
      error: { code: 'server-error', message: '服务器内部错误，请稍后重试。' },
    })
  }
  return true
}

const server = http.createServer(async (req, res) => {
  securityHeaders(res)

  let pathname
  try {
    pathname = new URL(req.url || '/', 'http://localhost').pathname
  } catch {
    sendJson(res, 400, { ok: false, error: { code: 'bad-url', message: '请求地址无效。' } })
    return
  }

  if (pathname.startsWith('/api/')) {
    const handled = await handleApi(req, res, pathname)
    if (!handled) {
      sendJson(res, 404, {
        ok: false,
        error: { code: 'not-found', message: '接口不存在。' },
      })
    }
    return
  }

  const entry = staticFiles.get(pathname)
  if (!entry) {
    res.statusCode = 404
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    res.end('404 Not Found')
    return
  }

  const [file, type] = entry
  try {
    const body = await readFile(new URL(`./${file}`, import.meta.url))
    res.statusCode = 200
    res.setHeader('Content-Type', type)
    res.setHeader('Cache-Control', file === 'index.html' ? 'no-cache' : 'public, max-age=300')
    res.end(body)
  } catch (error) {
    console.error('[lit-assistant] static file error:', error)
    res.statusCode = 500
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    res.end('500 Internal Server Error')
  }
})

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n  Lit Assistant web app`)
  console.log(`  Local:   http://localhost:${PORT}`)
  console.log(`  Mode:    ${process.env.MOCK_MODE === '1' ? 'mock demo' : 'live model'}`)
  console.log(`  Max input: ${MAX_INPUT_CHARS} characters\n`)
})
